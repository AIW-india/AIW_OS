import { prisma } from '../../database/prisma.js';
import { checkProjectAccess } from '../projects/project-scope.js';

export interface DesignScopeCheckResult {
  hasAccess: boolean;
  packageExists: boolean;
  isOwnerOrSuperAdmin: boolean;
  isProjectManager: boolean;
  isAssignedDesigner: boolean;
  canReview: boolean;
  canApproveInternal: boolean;
}

/**
 * Validates whether the requesting user has access to a specific design package
 * based on organisation boundary, project-level access, and design assignment.
 */
export async function checkDesignAccess(
  organisationId: string,
  designPackageId: string,
  userId: string,
  userPermissions: string[],
): Promise<DesignScopeCheckResult> {
  const isSuperAdminOrOrgAdmin =
    userPermissions.includes('designs.approve_internal') ||
    userPermissions.includes('organisation.manage') ||
    userPermissions.includes('projects.view_all');

  const pkg = await prisma.designPackage.findFirst({
    where: { id: designPackageId, organisationId },
    select: {
      id: true,
      projectId: true,
      assignedDesignerId: true,
      project: {
        select: {
          projectManagerId: true,
        },
      },
    },
  });

  if (!pkg) {
    return {
      hasAccess: false,
      packageExists: false,
      isOwnerOrSuperAdmin: isSuperAdminOrOrgAdmin,
      isProjectManager: false,
      isAssignedDesigner: false,
      canReview: false,
      canApproveInternal: false,
    };
  }

  // Check project scope
  const projectScope = await checkProjectAccess(
    organisationId,
    pkg.projectId,
    userId,
    userPermissions,
  );

  const isAssignedDesigner = pkg.assignedDesignerId === userId;
  const isProjectManager = pkg.project.projectManagerId === userId;

  const hasAccess =
    isSuperAdminOrOrgAdmin ||
    isProjectManager ||
    isAssignedDesigner ||
    projectScope.hasAccess;

  const canReview =
    userPermissions.includes('designs.review') && (isSuperAdminOrOrgAdmin || isProjectManager);

  const canApproveInternal =
    userPermissions.includes('designs.approve_internal') && (isSuperAdminOrOrgAdmin || isProjectManager);

  return {
    hasAccess,
    packageExists: true,
    isOwnerOrSuperAdmin: isSuperAdminOrOrgAdmin,
    isProjectManager,
    isAssignedDesigner,
    canReview,
    canApproveInternal,
  };
}
