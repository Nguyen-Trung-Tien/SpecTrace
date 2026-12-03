import { describe, expect, it, vi } from "vitest";
import type { DbOrTx } from "../../database/database.module.js";
import { CountersService } from "./counters.service.js";

describe("CountersService", () => {
  it("atomically upserts project_counters and formats entity code", async () => {
    const returningMock = vi.fn().mockResolvedValue([{ lastValue: 7 }]);
    const onConflictDoUpdateMock = vi.fn().mockReturnValue({ returning: returningMock });
    const valuesMock = vi.fn().mockReturnValue({ onConflictDoUpdate: onConflictDoUpdateMock });
    const insertMock = vi.fn().mockReturnValue({ values: valuesMock });
    const mockTx = { insert: insertMock } as unknown as DbOrTx;

    const service = new CountersService();
    const code = await service.nextCode(
      mockTx,
      "01938b00-0000-7000-8000-000000000010",
      "spc",
      "REQ",
    );

    expect(code).toBe("SPC-REQ-007");
    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(onConflictDoUpdateMock).toHaveBeenCalledTimes(1);
  });
});
