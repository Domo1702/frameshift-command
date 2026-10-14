import { version } from '../../package.json';

declare const __FRAMESHIFT_PREVIEW__: boolean;
declare const __FRAMESHIFT_PREVIEW_VERSION__: string;

export const previewBuild = __FRAMESHIFT_PREVIEW__;
export const applicationVersion = previewBuild ? __FRAMESHIFT_PREVIEW_VERSION__ : version;
