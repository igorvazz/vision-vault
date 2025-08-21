/**
 * Access Control Service Interface
 *
 * This service is responsible for managing access control to assets by users
 *
 * Note: Keep the implementation simple and hardcode authorized container Ids
 * for a few users and tenants you are testing with. More interested in how the
 * results of this service are used in the search service
 */

export class AccessControlService {
  /**
   * In-memory ACL map `{ [tenantId]: { [userId]: string[] } }`.
   * In production this would come from an RBAC service or IAM policies but
   * is hard-coded here for demonstration purposes.
   */
  private static ACL_DATA: Record<string, Record<string, string[]>> = {
    // Example tenant with two users
    "7890": {
      "1234": ["container1", "container2", "container3"],
      "5678": ["container2"],
    },
    // Fallback tenant
    "default": {
      "*": ["container1"],
    },
  };

  /**
   * Return list of containerIds the user can access within the tenant.
   * Falls back to a wildcard or a default public list if no explicit grant found.
   */
  getAuthorizedContainerIds(userId: string, tenantId: string): string[] {
    const tenantAcl = AccessControlService.ACL_DATA[tenantId] ?? {};
    return (
      tenantAcl[userId] ||
      tenantAcl["*"] ||
      AccessControlService.ACL_DATA["default"]["*"]
    );
  }
}
