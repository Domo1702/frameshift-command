import '@testing-library/jest-dom/vitest';
import { translator } from '../localization/i18n';

await translator.initialize('en-GB');
