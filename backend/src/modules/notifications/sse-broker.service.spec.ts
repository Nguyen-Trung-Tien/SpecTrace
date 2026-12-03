import { EventEmitter } from "node:events";
import { ErrorCode } from "@spectrace/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppException } from "../../common/exceptions/app.exception.js";
import { SseBrokerService } from "./sse-broker.service.js";

function createMockReqReply() {
  const reqRaw = new EventEmitter();
  const replyRaw = new EventEmitter() as EventEmitter & {
    writableEnded: boolean;
    destroyed: boolean;
    setHeader: ReturnType<typeof vi.fn>;
    writeHead: ReturnType<typeof vi.fn>;
    write: ReturnType<typeof vi.fn>;
    end: ReturnType<typeof vi.fn>;
  };
  replyRaw.writableEnded = false;
  replyRaw.destroyed = false;
  replyRaw.setHeader = vi.fn();
  replyRaw.writeHead = vi.fn();
  replyRaw.write = vi.fn();
  replyRaw.end = vi.fn(() => {
    replyRaw.writableEnded = true;
  });

  const reply = {
    hijack: vi.fn(),
    getHeaders: vi.fn(() => ({})),
    raw: replyRaw,
  };

  return { req: { raw: reqRaw }, reply, reqRaw, replyRaw };
}

describe("SseBrokerService", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("cleans up subscriber and heartbeat timer when client closes connection", () => {
    vi.useFakeTimers();
    const broker = new SseBrokerService();
    const { req, reply, reqRaw, replyRaw } = createMockReqReply();

    broker.subscribe("proj-1", "user-1", req as never, reply as never);
    expect(broker.getProjectSubscriberCount("proj-1")).toBe(1);
    expect(broker.getUserConnectionCount("user-1")).toBe(1);

    vi.advanceTimersByTime(25_000);
    expect(replyRaw.write).toHaveBeenCalledWith(": keep-alive\n\n");

    reqRaw.emit("close");
    expect(broker.getProjectSubscriberCount("proj-1")).toBe(0);
    expect(broker.getUserConnectionCount("user-1")).toBe(0);
    expect(replyRaw.end).toHaveBeenCalledTimes(1);
  });

  it("enforces per-user SSE connection cap", () => {
    const broker = new SseBrokerService();
    for (let i = 0; i < 5; i += 1) {
      const { req, reply } = createMockReqReply();
      broker.subscribe("proj-1", "user-1", req as never, reply as never);
    }

    const { req, reply } = createMockReqReply();
    expect(() => broker.subscribe("proj-1", "user-1", req as never, reply as never)).toThrowError(
      AppException,
    );

    try {
      broker.subscribe("proj-1", "user-1", req as never, reply as never);
    } catch (err) {
      expect((err as AppException).code).toBe(ErrorCode.SSE_CONNECTION_LIMIT);
    }

    broker.onModuleDestroy();
    expect(broker.getProjectSubscriberCount("proj-1")).toBe(0);
    expect(broker.getUserConnectionCount("user-1")).toBe(0);
  });
});
