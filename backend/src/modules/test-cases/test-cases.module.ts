import { Module } from "@nestjs/common";
import { ProjectsModule } from "../projects/projects.module.js";
import { RequirementsModule } from "../requirements/requirements.module.js";
import { TestCasesController } from "./test-cases.controller.js";
import { TestCasesRepository } from "./test-cases.repository.js";
import { TestCasesService } from "./test-cases.service.js";

@Module({
  imports: [ProjectsModule, RequirementsModule],
  controllers: [TestCasesController],
  providers: [TestCasesRepository, TestCasesService],
  exports: [TestCasesRepository, TestCasesService],
})
export class TestCasesModule {}
