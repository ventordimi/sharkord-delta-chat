// The texts of the plugin come first, then those of Sharkord and of the app.

import i18n from 'i18next';
import { useTranslation } from 'react-i18next';

const PLACES = ['delta-chat', 'common', 'app'];

export const useTexts = () => useTranslation(PLACES, { nsMode: 'fallback' });
export const text = (key, values) => i18n.t(key, { ns: PLACES, ...values });
