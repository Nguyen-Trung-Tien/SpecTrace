# Examples: SpecTrace Vitest & Supertest Reference Specs

---

## 1. Atomic Counter Concurrency Integration Test

```ts
it("generates 20 unique sequential requirement codes under concurrent requests", async () => {
  const requests = Array.from({ length: 20 }, (_, i) =>
    request(app.getHttpServer())
      .post(`/api/v1/projects/${projectId}/requirements`)
      .set("Authorization", `Bearer ${baToken}`)
      .send({ title: `Concurrent Req ${i}`, description: "Spec body" }),
  );

  const responses = await Promise.all(requests);
  for (const res of responses) {
    expect(res.status).toBe(201);
  }

  const codes = responses.map((r) => r.body.data.code).sort();
  const expected = Array.from({ length: 20 }, (_, i) => `SPC-REQ-${String(i + 1).padStart(3, "0")}`);
  expect(codes).toEqual(expected);
});
```

---

## 2. ACID Transaction Rollback + Post-Commit SSE Guarantee

```ts
it("rolls back version bump and test case flagging and emits zero SSE events when audit insert fails", async () => {
  const sseSpy = vi.spyOn(sseEventBus, "emitToProject");
  vi.spyOn(auditLogsService, "record").mockRejectedValueOnce(new Error("Simulated DB failure"));

  const res = await request(app.getHttpServer())
    .patch(`/api/v1/projects/${projectId}/requirements/${reqId}`)
    .set("Authorization", `Bearer ${baToken}`)
    .send({ description: "Updated spec content", expectedVersion: 1 });

  expect(res.status).toBe(500);

  const reqRow = await requirementsRepo.findById(projectId, reqId);
  const tcRow = await testCasesRepo.findById(projectId, linkedTcId);
  expect(reqRow?.version).toBe(1);
  expect(tcRow?.status).toBe("READY");
  expect(sseSpy).not.toHaveBeenCalled();
});
```

---

## 3. Anti-IDOR Cross-Project Isolation Test

```ts
it("rejects linking a Test Case from Project B into a Requirement in Project A", async () => {
  const res = await request(app.getHttpServer())
    .post(`/api/v1/projects/${projectAId}/test-cases/${projectBTcId}/links`)
    .set("Authorization", `Bearer ${sharedUserToken}`)
    .send({ requirementId: projectAReqId });

  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe("TC_NOT_FOUND");
});
```

---

## 4. SSE Memory Leak & Cleanup Unit Test

```ts
it("cleans up all timers, subscribers, and map entries after 100 disconnects", () => {
  vi.useFakeTimers();
  for (let i = 0; i < 100; i += 1) {
    const reqRaw = new EventEmitter();
    const replyRaw = Object.assign(new EventEmitter(), {
      writableEnded: false,
      destroyed: false,
      write: vi.fn(),
      end: vi.fn(),
    });
    sseService.subscribe(projectId, `user-${i % 25}`, reqRaw, replyRaw);
    reqRaw.emit("close");
  }

  expect(sseService.getProjectSubscriberCount(projectId)).toBe(0);
  expect(sseService.getTrackedProjectCount()).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
});
```
