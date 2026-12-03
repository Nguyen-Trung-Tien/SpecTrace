import { Global, Module } from "@nestjs/common";
import { ProjectsModule } from "../projects/projects.module.js";
import { NotificationsController } from "./notifications.controller.js";
import { NotificationsRepository } from "./notifications.repository.js";
import { NotificationsService } from "./notifications.service.js";
import { ProjectEventsController } from "./project-events.controller.js";
import { SseBrokerService } from "./sse-broker.service.js";

@Global()
@Module({
  imports: [ProjectsModule],
  controllers: [NotificationsController, ProjectEventsController],
  providers: [NotificationsRepository, SseBrokerService, NotificationsService],
  exports: [NotificationsService, SseBrokerService],
})
export class NotificationsModule {}
