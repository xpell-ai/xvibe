import type {
  XVibeIntentEngineRequest,
  XVibeIntentResult,
} from "../XVibeTypes.js";
import {
  inspect_runtime_debug_repair,
  should_route_runtime_debug_repair,
} from "../Runtime/RuntimeDebugRepair.js";
import type { XVibeIntentProcessor } from "./XVibeIntentProcessor.js";

export class RuntimeDebugRepairProcessor implements XVibeIntentProcessor {
  private diagnostic_reason = "runtime_debug_repair_not_matched";

  async analyze(
    request: XVibeIntentEngineRequest,
  ): Promise<XVibeIntentResult | null> {
    if (!should_route_runtime_debug_repair(request)) {
      this.diagnostic_reason = "not_post_build_debug_repair_prompt";
      return null;
    }

    const result = await inspect_runtime_debug_repair(request);
    this.diagnostic_reason = result
      ? "runtime_debug_repair_matched"
      : "runtime_debug_repair_not_matched";
    return result;
  }

  _diagnostic_reason(): string | undefined {
    return this.diagnostic_reason;
  }
}
