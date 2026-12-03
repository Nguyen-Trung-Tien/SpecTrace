import { SetMetadata } from "@nestjs/common";
import type { ProjectRole } from "@spectrace/shared";

export const ROLES_KEY = "projectRoles";
export const Roles = (...roles: ProjectRole[]) => SetMetadata(ROLES_KEY, roles);
