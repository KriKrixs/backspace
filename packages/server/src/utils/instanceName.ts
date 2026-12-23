/**
 * The name an instance carries until an admin picks one.
 *
 * The `instance_settings.instance_name` column still defaults to `Backspace`,
 * the name of the project the first migration was written for: changing a column
 * default means rebuilding the table on every existing database. `ensureDefaults`
 * writes this name when it creates the row, so the column default is never used.
 */
export const DEFAULT_INSTANCE_NAME = 'PeerVox';
