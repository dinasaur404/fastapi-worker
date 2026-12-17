// @ts-nocheck
/* eslint-disable */
import { WorkflowEntrypoint } from "cloudflare:workers";

export class CI extends WorkflowEntrypoint {
	async run(event: any, step: any) {
		const { checkout } = event.payload;

		const runCheck = async (name: string, command: string) => {
			const t0 = Date.now();
			const res = await step.runner(name, {
				image: "workflows/python",
				command,
				inputs: [checkout],
				cache: "auto",
			});
			return {
				name,
				passed: res.exitCode === 0,
				exitCode: res.exitCode,
				cached: res.cached === true,
				durationMs: Date.now() - t0,
				logs: res.logs?.data ?? "",
			};
		};

		const checks = await Promise.all([
			runCheck("py-syntax", "cd repo && python3 -m py_compile \"src/asgi.py\" \"src/exceptions.py\" \"src/logger.py\" \"src/uvicorn.py\" \"src/worker.py\" && echo \"py_compile OK (5 files)\""),
			runCheck("validate-config", "cd repo && node -e 'const fs=require(\"fs\"); const s=fs.readFileSync(\"wrangler.jsonc\",\"utf8\").replace(/^\\s*\\/\\/.*$/gm,\"\").replace(/\\/\\*[\\s\\S]*?\\*\\//g,\"\").replace(/,(\\s*[}\\]])/g,\"$1\"); JSON.parse(s); console.log(\"wrangler.jsonc valid\");' && test -s vendor.txt && echo \"vendor.txt OK ($(wc -l < vendor.txt) lines)\""),
		]);

		const failed = checks.filter((s) => !s.passed);
		return {
			passed: failed.length === 0,
			steps: checks,
			logs: failed.map((s) => `=== ${s.name} ===\n${s.logs}`).join("\n\n"),
		};
	}
}
