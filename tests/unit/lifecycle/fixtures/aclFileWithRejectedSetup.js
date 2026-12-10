export default {
  /**
   * Fails to load the permissions of the user.
   * @returns A promise rejected with an HTTP error.
   */
  setup: async () => {
    throw new Error('HTTP 403');
  },
  functions: {
    /**
     * Allows every user.
     * @returns Always `true`.
     */
    isAuditor: () => true,
  },
};
