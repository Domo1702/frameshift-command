import { version } from '../../package.json';

declare const __FRAMESHIFT_PREVIEW__: boolean;

export const previewBuild = __FRAMESHIFT_PREVIEW__;
export const applicationVersion = previewBuild ? '0.3.0-preview.2' : version;
