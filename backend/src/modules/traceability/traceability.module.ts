import { Module } from "@nestjs/common";
import { ProjectsModule } from "../projects/projects.module.js";
import { TraceabilityController } from "./traceability.controller.js";
import { TraceabilityRepository } from "./traceability.repository.js";
import { TraceabilityService } from "./traceability.service.js";

@Module({
  imports: [ProjectsModule],
  controllers: [TraceabilityController],
  providers: [TraceabilityRepository, TraceabilityService],
  exports: [TraceabilityService],
})
export class TraceabilityModule {}
