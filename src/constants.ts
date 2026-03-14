/** Shared limits used for validation and DoS protection across the extension. */

export const MAX_NAME_LENGTH = 200;
export const MAX_TEXT_LENGTH = 100_000;
export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_STORAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
