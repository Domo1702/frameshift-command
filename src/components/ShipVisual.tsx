import { useTranslation } from 'react-i18next';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Upload, ZoomIn, ZoomOut } from 'lucide-react';
import { hullKey, modelStorage, readModelFile, type ShipModelAsset } from '../lib/ship-models';
import { shipName } from '../lib/catalog';
import { shipPhoto } from '../lib/ship-photos';
import type { ModelControls } from './ShipModelCanvas';
import { Button } from './ui/button';
import { LocalizedError, localizedText, type CatalogueText } from '../lib/localized-text';
const ModelCanvas = lazy(() => import('./ShipModelCanvas'));
const illustrations = new Set(
  Object.keys(import.meta.glob('/public/ships/*.svg')).map((path) =>
    path.slice(path.lastIndexOf('/') + 1).replace('.svg', ''),
  ),
);
export function ShipVisual({ symbol, compact = false }: { symbol: string; compact?: boolean }) {
  return <ShipVisualContent key={hullKey(symbol)} symbol={symbol} compact={compact} />;
}
function ShipVisualContent({ symbol, compact }: { symbol: string; compact: boolean }) {
  const { t: l10n, i18n } = useTranslation('commander');
  const hull = hullKey(symbol),
    name = shipName(symbol);
  const photo = shipPhoto(symbol);
  const [photoReady, setPhotoReady] = useState(false),
    [photoFailed, setPhotoFailed] = useState(false),
    [showPhoto, setShowPhoto] = useState(false),
    [slidePaused, setSlidePaused] = useState(false);
  const [asset, setAsset] = useState<ShipModelAsset | null>(null);
  const hasIllustration = illustrations.has(hull);
  const hasHullVisual = !!asset || hasIllustration;
  const displayPhoto = !!photo && !photoFailed && (showPhoto || !hasHullVisual);
  useEffect(() => {
    if (!hasHullVisual || !photoReady || photoFailed || slidePaused) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') setShowPhoto((current) => !current);
    }, 30000);
    return () => clearInterval(timer);
  }, [hasHullVisual, photoReady, photoFailed, slidePaused, showPhoto]);
  const [ready, setReady] = useState(false),
    [spinning, setSpinning] = useState(false),
    [message, setMessage] = useState<CatalogueText | string | null>(null);
  const controls = useRef<ModelControls>(null),
    fileInput = useRef<HTMLInputElement>(null);
  const pendingSave = useRef<ShipModelAsset | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void modelStorage(hull, 'get')
      .then((model) => {
        if (!cancelled && model) {
          setAsset((current) => current ?? model);
          setToolsOpen(true);
        }
      })
      .catch(() => {
        if (!cancelled) setMessage({ key: 'commander:shipModel.error.storageUnavailable' });
      });
    return () => {
      cancelled = true;
    };
  }, [hull]);
  const onReady = useCallback(() => {
    setReady(true);
    const pending = pendingSave.current;
    pendingSave.current = null;
    if (pending)
      void modelStorage(pending.hull, 'put', pending)
        .then(() => setMessage({ key: 'commander:shipModel.message.savedForHull' }))
        .catch(() => setMessage({ key: 'commander:shipModel.message.openedNotSaved' }));
  }, []);
  const onError = useCallback(
    (error: CatalogueText | string) => {
      pendingSave.current = null;
      setAsset(null);
      setReady(false);
      setMessage(error);
    },
    [setAsset],
  );
  const importFile = async (file?: File) => {
    if (!file) return;
    setToolsOpen(true);
    try {
      const next = await readModelFile(file, hull);
      pendingSave.current = next;
      setReady(false);
      setMessage({ key: 'commander:shipModel.message.opening' });
      setAsset(next);
    } catch (error) {
      setMessage(
        error instanceof LocalizedError
          ? error.text
          : { key: 'commander:shipModel.error.readFailed' },
      );
    }
    if (fileInput.current) fileInput.current.value = '';
  };
  const remove = async () => {
    try {
      await modelStorage(hull, 'delete');
      pendingSave.current = null;
      setAsset(null);
      setReady(false);
      setSpinning(false);
      setMessage({ key: 'commander:shipModel.message.removed' });
    } catch {
      setMessage({ key: 'commander:shipModel.error.removeFailed' });
    }
  };
  const illustration = hasIllustration ? (
    <img
      className="ship-illustration"
      src={`/ships/${hull}.svg`}
      alt={l10n('shipVisualContent.alt.hullIllustration', { name: String(name) })}
    />
  ) : (
    <div className="ship-model-missing">{l10n('shipVisualContent.text.noHullArtwork')}</div>
  );
  return (
    <div className={`ship-visual${compact ? ' ship-visual-compact' : ''}`} data-hull={hull}>
      <div className="ship-view-stage">
        <div
          className="ship-current-visual"
          hidden={displayPhoto}
          onPointerDown={() => {
            if (asset) setSlidePaused(true);
          }}
        >
          {asset ? (
            <Suspense fallback={illustration}>
              <ModelCanvas
                asset={asset}
                spinning={spinning && !showPhoto}
                onReady={onReady}
                onError={onError}
                ref={controls}
              />
            </Suspense>
          ) : (
            illustration
          )}
        </div>
        {photo && !photoFailed && (
          <img
            className="ship-photo"
            src={photo.local}
            alt={l10n('shipVisualContent.alt.shipPhoto', { name: String(name) })}
            hidden={!displayPhoto}
            onLoad={() => setPhotoReady(true)}
            onError={() => {
              setPhotoFailed(true);
              setShowPhoto(false);
            }}
          />
        )}
      </div>
      <div className="ship-visual-caption">
        <span className="ship-view-label">
          {displayPhoto
            ? l10n('shipVisualContent.text.shipPhoto', {
                value: String(photo && 'provider' in photo ? photo.provider : 'Frontier'),
              })
            : asset
              ? l10n('shipVisualContent.text.local', {
                  value: ready ? '3D' : 'Loading 3D',
                  value2: asset.format.toUpperCase(),
                })
              : l10n('shipVisualContent.text.dHullIllustration')}
        </span>
        {hasHullVisual && photoReady && !photoFailed && (
          <div
            className="ship-slideshow-controls"
            role="group"
            aria-label={l10n('shipVisualContent.accessible.shipImageSlideshow')}
          >
            <button
              type="button"
              aria-label={l10n('shipVisualContent.accessible.showCurrentShip')}
              aria-pressed={!showPhoto}
              onClick={() => setShowPhoto(false)}
            >
              {l10n('shipVisualContent.action.hull')}
            </button>
            <button
              type="button"
              aria-label={l10n('shipVisualContent.accessible.showMatchingShip')}
              aria-pressed={showPhoto}
              onClick={() => setShowPhoto(true)}
            >
              {l10n('shipVisualContent.action.photo')}
            </button>
            <button
              type="button"
              aria-label={
                slidePaused
                  ? l10n('shipVisualContent.accessible.resumeShipSlideshow')
                  : l10n('shipVisualContent.accessible.pauseShipSlideshow')
              }
              aria-pressed={slidePaused}
              onClick={() => setSlidePaused((value) => !value)}
              title={l10n('shipVisualContent.title.alternatesEverySeconds')}
            >
              {slidePaused ? <Play size={12} /> : <Pause size={12} />}
            </button>
          </div>
        )}
      </div>
      {compact && (
        <button
          className="ship-tools-toggle"
          aria-expanded={toolsOpen}
          onClick={() => setToolsOpen(!toolsOpen)}
        >
          {l10n('shipVisualContent.action.dModelViewer')}
          <span>{toolsOpen ? '−' : '+'}</span>
        </button>
      )}
      <div className={compact && !toolsOpen ? 'ship-toolbox collapsed' : 'ship-toolbox'}>
        {asset && (
          <div className="ship-view-controls">
            <Button
              size="sm"
              variant="outline"
              disabled={!ready || showPhoto}
              onClick={() => setSpinning(!spinning)}
              aria-pressed={spinning}
            >
              {spinning ? <Pause size={16} /> : <Play size={16} />}
              {spinning
                ? l10n('shipVisualContent.action.pauseRotation')
                : l10n('shipVisualContent.action.autoRotate')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!ready || showPhoto}
              onClick={() => controls.current?.zoom(0.85)}
              aria-label={l10n('shipVisualContent.accessible.zoomShip')}
            >
              <ZoomIn size={18} />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!ready || showPhoto}
              onClick={() => controls.current?.zoom(1.15)}
              aria-label={l10n('shipVisualContent.accessible.zoomOutShip')}
            >
              <ZoomOut size={18} />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!ready || showPhoto}
              onClick={() => controls.current?.reset()}
            >
              <RotateCcw size={16} />
              {l10n('shipVisualContent.action.resetView')}
            </Button>
          </div>
        )}
        <div className="ship-import-controls">
          <input
            ref={fileInput}
            type="file"
            accept=".glb,.stl"
            aria-label={l10n('shipVisualContent.accessible.importDModel', { name: String(name) })}
            onChange={(event) => void importFile(event.target.files?.[0])}
            hidden
          />
          <Button size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
            <Upload size={16} />
            {asset
              ? l10n('shipVisualContent.action.replaceMesh')
              : l10n('shipVisualContent.action.importDMesh')}
          </Button>
          {asset ? (
            <Button size="sm" variant="ghost" onClick={() => void remove()}>
              {l10n('shipVisualContent.action.removeMesh')}
            </Button>
          ) : (
            <span className="subtle">{l10n('shipVisualContent.text.glbStlSaved')}</span>
          )}
        </div>
        {asset && (
          <p className="subtle ship-model-filename" title={asset.name}>
            {l10n('shipVisualContent.message.dragRotateScroll', { name: asset.name })}
          </p>
        )}
        {message && (
          <p className="ship-model-message" role="status">
            {typeof message === 'string' ? message : localizedText(i18n, message)}
          </p>
        )}
      </div>
    </div>
  );
}
