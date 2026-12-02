import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Upload, ZoomIn, ZoomOut } from 'lucide-react';
import { hullKey, modelStorage, readModelFile, type ShipModelAsset } from '../lib/ship-models';
import { shipName } from '../lib/catalog';
import { shipPhoto } from '../lib/ship-photos';
import type { ModelControls } from './ShipModelCanvas';
import { Button } from './ui/button';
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
  const hull = hullKey(symbol),
    name = shipName(symbol);
  const photo = shipPhoto(symbol);
  const [photoReady, setPhotoReady] = useState(false),
    [photoFailed, setPhotoFailed] = useState(false),
    [showPhoto, setShowPhoto] = useState(false),
    [slidePaused, setSlidePaused] = useState(false);
  useEffect(() => {
    if (!photoReady || photoFailed || slidePaused) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') setShowPhoto((current) => !current);
    }, 30000);
    return () => clearInterval(timer);
  }, [photoReady, photoFailed, slidePaused, showPhoto]);
  const [asset, setAsset] = useState<ShipModelAsset | null>(null);
  const [ready, setReady] = useState(false),
    [spinning, setSpinning] = useState(false),
    [message, setMessage] = useState('');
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
        if (!cancelled) setMessage('Local model storage is unavailable.');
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
        .then(() => setMessage('Saved for this hull.'))
        .catch(() => setMessage('Model opened, but local storage could not save it.'));
  }, []);
  const onError = useCallback((error: string) => {
    pendingSave.current = null;
    setAsset(null);
    setReady(false);
    setMessage(error);
  }, []);
  const importFile = async (file?: File) => {
    if (!file) return;
    setToolsOpen(true);
    try {
      const next = await readModelFile(file, hull);
      pendingSave.current = next;
      setReady(false);
      setMessage('Opening model…');
      setAsset(next);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not read the file.');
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
      setMessage('Removed saved model for this hull.');
    } catch {
      setMessage('Could not remove the saved model.');
    }
  };
  const illustration = illustrations.has(hull) ? (
    <img
      className="ship-illustration"
      src={`/ships/${hull}.svg`}
      alt={`${name} hull illustration`}
    />
  ) : (
    <div className="ship-model-missing">No hull artwork available</div>
  );
  return (
    <div className={`ship-visual${compact ? ' ship-visual-compact' : ''}`} data-hull={hull}>
      <div className="ship-view-stage">
        <div
          className="ship-current-visual"
          hidden={showPhoto && !photoFailed}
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
            alt={`${name} ship photo`}
            hidden={!showPhoto}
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
          {showPhoto && !photoFailed
            ? `Ship photo · ${photo && 'provider' in photo ? photo.provider : 'Frontier'}`
            : asset
              ? `${ready ? '3D' : 'Loading 3D'} · local ${asset.format.toUpperCase()}`
              : '2D hull illustration'}
        </span>
        {photoReady && !photoFailed && (
          <div className="ship-slideshow-controls" role="group" aria-label="Ship image slideshow">
            <button
              type="button"
              aria-label="Show current ship visual"
              aria-pressed={!showPhoto}
              onClick={() => setShowPhoto(false)}
            >
              Hull
            </button>
            <button
              type="button"
              aria-label="Show matching ship photo"
              aria-pressed={showPhoto}
              onClick={() => setShowPhoto(true)}
            >
              Photo
            </button>
            <button
              type="button"
              aria-label={slidePaused ? 'Resume ship slideshow' : 'Pause ship slideshow'}
              aria-pressed={slidePaused}
              onClick={() => setSlidePaused((value) => !value)}
              title="Alternates every 30 seconds"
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
          3D model & viewer controls <span>{toolsOpen ? '−' : '+'}</span>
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
              {spinning ? 'Pause rotation' : 'Auto rotate'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!ready || showPhoto}
              onClick={() => controls.current?.zoom(0.85)}
              aria-label="Zoom in on ship"
            >
              <ZoomIn size={18} />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!ready || showPhoto}
              onClick={() => controls.current?.zoom(1.15)}
              aria-label="Zoom out from ship"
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
              Reset view
            </Button>
          </div>
        )}
        <div className="ship-import-controls">
          <input
            ref={fileInput}
            type="file"
            accept=".glb,.stl"
            aria-label={`Import 3D model for ${name}`}
            onChange={(event) => void importFile(event.target.files?.[0])}
            hidden
          />
          <Button size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
            <Upload size={16} />
            {asset ? 'Replace mesh' : 'Import 3D mesh'}
          </Button>
          {asset ? (
            <Button size="sm" variant="ghost" onClick={() => void remove()}>
              Remove mesh
            </Button>
          ) : (
            <span className="subtle">GLB / STL · saved per hull</span>
          )}
        </div>
        {asset && (
          <p className="subtle ship-model-filename" title={asset.name}>
            {asset.name} · drag to rotate, scroll to zoom
          </p>
        )}
        {message && (
          <p className="ship-model-message" role="status">
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
