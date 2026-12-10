export default {
  /**
   * Returns an attribute, which must never be merged since the file has no functions.
   * @returns The attributes to merge into the user attributes.
   */
  setup: () => ({ fromSetup: true }),
};
