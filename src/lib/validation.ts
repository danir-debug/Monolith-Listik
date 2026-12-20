export const DISCORD_HANDLE_REGEX = /^@[a-z0-9_.]{2,32}$/;
export const DISCORD_HANDLE_KEY_REGEX = /^[a-z0-9_]{2,64}$/;
export const GD_USERNAME_REGEX = /^[a-zA-Z0-9 _\-]{0,32}$/;

export const DISPLAY_NAME_MIN = 1;
export const DISPLAY_NAME_MAX = 60;
export const BIO_MAX = 240;
export const PHOTO_URL_MAX = 30000;
export const PHOTO_HTTP_URL_MAX = 500;
export const PHOTO_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const GD_USERNAME_MAX = 32;
export const YOUTUBE_URL_MAX = 500;
export const YOUTUBE_URL_REGEX = /^https?:\/\/([a-zA-Z0-9-]+\.)?(youtube\.com|youtu\.be)(\/.*)?$/;
export const TITLE_MAX = 32;
export const TITLE_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
export const DEFAULT_TITLE_COLOR = '#f5f5f5';

export interface ValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export function encodeDiscordHandleKey(normalizedHandle: string): string {
  const bare = normalizedHandle.startsWith('@')
    ? normalizedHandle.slice(1)
    : normalizedHandle;
  return bare.replaceAll('_', '_u').replaceAll('.', '_d');
}

export function validateDiscordHandle(rawInput: string): ValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      error: 'Укажите Discord с @ в начале, например @player_name',
    };
  }
  if (!trimmed.startsWith('@')) {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Обязательно укажите символ @ перед ником',
    };
  }
  const normalized = trimmed.toLowerCase();
  const bare = normalized.slice(1);
  if (bare.length < 2 || bare.length > 32) {
    return {
      valid: false,
      normalized,
      error: 'После @ должно быть от 2 до 32 символов',
    };
  }
  if (bare.includes('..')) {
    return {
      valid: false,
      normalized,
      error: 'Две точки подряд в Discord не допускаются',
    };
  }
  if (!DISCORD_HANDLE_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Допустимы только a–z, 0–9, точка (.) и _',
    };
  }
  if (!DISCORD_HANDLE_KEY_REGEX.test(encodeDiscordHandleKey(normalized))) {
    return {
      valid: false,
      normalized,
      error: 'Некорректный формат @discord',
    };
  }
  return { valid: true, normalized };
}

export function validateDisplayName(rawInput: string): ValidationResult {
  const normalized = rawInput.trim();
  if (normalized.length < DISPLAY_NAME_MIN) {
    return { valid: false, normalized, error: 'Имя не может быть пустым' };
  }
  if (normalized.length > DISPLAY_NAME_MAX) {
    return {
      valid: false,
      normalized: normalized.slice(0, DISPLAY_NAME_MAX),
      error: `Максимум ${DISPLAY_NAME_MAX} символов`,
    };
  }
  return { valid: true, normalized };
}

export function validateGdUsername(rawInput: string): ValidationResult {
  const normalized = rawInput.trim();
  if (normalized.length > GD_USERNAME_MAX) {
    return {
      valid: false,
      normalized: normalized.slice(0, GD_USERNAME_MAX),
      error: `Максимум ${GD_USERNAME_MAX} символов`,
    };
  }
  if (!GD_USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Только латиница, цифры, пробел, дефис и _',
    };
  }
  return { valid: true, normalized };
}

export function validateBio(rawInput: string): ValidationResult {
  const normalized = rawInput.trim();
  if (normalized.length > BIO_MAX) {
    return {
      valid: false,
      normalized: normalized.slice(0, BIO_MAX),
      error: `Максимум ${BIO_MAX} символов`,
    };
  }
  return { valid: true, normalized };
}

export function sanitizePhotoUrl(rawUrl: string | null | undefined): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed || trimmed.length > PHOTO_URL_MAX) return '';
  if (PHOTO_DATA_URL_REGEX.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.length > PHOTO_HTTP_URL_MAX) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

export function validatePhotoUrl(rawUrl: string): ValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  if (trimmed.startsWith('data:image/')) {
    if (trimmed.length > PHOTO_URL_MAX || !PHOTO_DATA_URL_REGEX.test(trimmed)) {
      return {
        valid: false,
        normalized: '',
        error: 'Загруженное изображение слишком большое. Попробуйте другое фото.',
      };
    }
    return { valid: true, normalized: trimmed };
  }
  if (trimmed.length > PHOTO_HTTP_URL_MAX) {
    return {
      valid: false,
      normalized: '',
      error: 'Ссылка на картинку слишком длинная (максимум 500 символов).',
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        normalized: '',
        error: 'Ссылка должна начинаться с https:// или http://',
      };
    }
    return { valid: true, normalized: trimmed };
  } catch {
    return {
      valid: false,
      normalized: '',
      error: 'Укажите корректную ссылку на изображение (https://...)',
    };
  }
}

export function validateYoutubeUrl(rawUrl: string): ValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (withProtocol.length > YOUTUBE_URL_MAX) {
    return {
      valid: false,
      normalized: '',
      error: `Ссылка слишком длинная (максимум ${YOUTUBE_URL_MAX} символов).`,
    };
  }
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        normalized: '',
        error: 'Ссылка должна начинаться с https:// или http://',
      };
    }
    const host = parsed.hostname.toLowerCase();
    const isYoutubeHost =
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be' ||
      host.endsWith('.youtu.be');
    if (!isYoutubeHost || !YOUTUBE_URL_REGEX.test(withProtocol)) {
      return {
        valid: false,
        normalized: '',
        error: 'Укажите ссылку на YouTube (youtube.com или youtu.be).',
      };
    }
    return { valid: true, normalized: withProtocol };
  } catch {
    return {
      valid: false,
      normalized: '',
      error: 'Некорректная ссылка на YouTube, например https://youtube.com/@channel',
    };
  }
}

export function sanitizeYoutubeUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl) return '';
  const result = validateYoutubeUrl(rawUrl);
  return result.valid ? result.normalized : '';
}

export function validatePlayerTitle(rawInput: string): ValidationResult {
  const normalized = rawInput.trim();
  if (normalized.length > TITLE_MAX) {
    return {
      valid: false,
      normalized: normalized.slice(0, TITLE_MAX),
      error: `Титул не должен превышать ${TITLE_MAX} символов`,
    };
  }
  return { valid: true, normalized };
}

export function validateTitleColor(rawInput: string): ValidationResult {
  const normalized = rawInput.trim();
  if (!normalized) {
    return { valid: true, normalized: '' };
  }
  if (!TITLE_COLOR_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Укажите цвет в формате #RRGGBB (например, #f5f5f5)',
    };
  }
  return { valid: true, normalized: normalized.toLowerCase() };
}

export function sanitizeTitleColor(rawColor: string | null | undefined): string {
  const trimmed = (rawColor ?? '').trim();
  if (!trimmed || !TITLE_COLOR_REGEX.test(trimmed)) return '';
  return trimmed.toLowerCase();
}

export function sanitizeHttpUrl(rawUrl: string | null | undefined): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed || trimmed.length > 500) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

