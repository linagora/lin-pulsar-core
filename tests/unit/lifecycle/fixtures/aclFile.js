export default {
  /**
   * Loads the permissions of the user.
   * @param context - The setup context.
   * @param context.user - The current user.
   * @param context.httpClient - The shared HTTP client.
   * @returns The attributes to merge into the user attributes.
   */
  async setup({ user, httpClient }) {
    const { data } = await httpClient.get('/me/permissions');
    return { permissions: data, setupUser: user.username };
  },
  functions: {
    /**
     * Allows the super administrators.
     * @param context - The evaluation context.
     * @param context.user - The current user.
     * @returns Whether the user is a super administrator.
     */
    isSuperAdmin: ({ user }) => user.attributes.permissions.superAdmin === true,
  },
};
