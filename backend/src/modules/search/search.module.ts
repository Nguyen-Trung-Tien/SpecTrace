import { Module } from "@nestjs/common";
import { ProjectsModule } from "../projects/projects.module.js";
import { SearchController } from "./search.controller.js";
import { SearchRepository } from "./search.repository.js";

@Module({
  imports: [ProjectsModule],
  controllers: [SearchController],
  providers: [SearchRepository],
})
export class SearchModule {}
