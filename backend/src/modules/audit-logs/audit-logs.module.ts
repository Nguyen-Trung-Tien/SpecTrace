import { Global, Module } from "@nestjs/common";
import { ProjectsModule } from "../projects/projects.module.js";
import { AuditLogsController } from "./audit-logs.controller.js";
import { AuditLogsService } from "./audit-logs.service.js";

@Global()
@Module({
  imports: [ProjectsModule],
  controllers: [AuditLogsController],
  providers: [AuditLogsService],
  exports: [AuditLogsService],
})
export class AuditLogsModule {}
