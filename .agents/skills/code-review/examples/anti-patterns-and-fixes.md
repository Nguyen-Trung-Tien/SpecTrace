# Examples: Anti-Patterns vs Remediated Code

---

## 1. IDOR — Unscoped Lookup vs Project-Scoped Repository

```ts
// BAD: attacker passes another project's bugId
async getBug(bugId: string) {
  return this.db.select().from(bugs).where(eq(bugs.id, bugId));
}

// GOOD: mandatory projectId + deletedAt scope
async getBug(projectId: string, bugId: string) {
  return this.db
    .select()
    .from(bugs)
    .where(and(eq(bugs.id, bugId), eq(bugs.projectId, projectId), isNull(bugs.deletedAt)))
    .limit(1);
}
```

---

## 2. Partial Update & SSE Leak Before Commit

```ts
// BAD: SSE fires even if audit log insert throws and rolls back
await this.db.transaction(async (tx) => {
  await this.repo.bumpVersion(tx, reqId);
  this.sseBus.emitToProject(projectId, "requirement.updated_impact", payload);
  await this.auditRepo.insert(tx, auditEntry); // fails -> rollback, but SSE already sent!
});

// GOOD: emit strictly after transaction resolves
const result = await this.db.transaction(async (tx) => {
  const updated = await this.repo.bumpVersion(tx, reqId);
  await this.auditRepo.insert(tx, auditEntry);
  return updated;
});
this.sseBus.emitToProject(projectId, "requirement.updated_impact", payload);
```

---

## 3. SSE Cleanup — Leaking Interval vs Idempotent Cleanup

```ts
// BAD: interval leaks forever if client closes tab abruptly
const timer = setInterval(() => reply.raw.write(": keep-alive\n\n"), 25000);

// GOOD: idempotent cleanup bound to close + error
let cleaned = false;
const cleanup = () => {
  if (cleaned) return;
  cleaned = true;
  clearInterval(timer);
  this.unsubscribe(projectId, userId, client);
};
req.raw.on("close", cleanup);
reply.raw.on("error", cleanup);
```
