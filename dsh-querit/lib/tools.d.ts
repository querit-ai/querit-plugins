import type { Context } from "@deepseek-ai/cordis";
import { type QueritProviderOptions } from "./provider.js";
/** Registers the Querit tools that expose options and responses beyond the native web seam. */
export declare function registerQueritTools(ctx: Context, options: () => QueritProviderOptions, ready: () => Promise<boolean>, maxOutputChars: number): void;
