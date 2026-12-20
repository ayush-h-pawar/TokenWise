# TokenWise • local gateway

Developed by Ayush Pawar

Run a real offline ticket classifier, connect a local chat model and test whether exact response reuse helps your application. ₹0 in API fees for the built-in model. No paid service, installation of Java dependencies or cloud account required. This is a single-computer development build.

## Start here

1. Download the main branch ZIP and extract it. Install JDK 21 if needed. On Windows double-click Start-TokenWise.bat. On any platform run `java TokenWise.java` in the extracted folder.
2. Keep that terminal open. Go to [Live gateway](http://127.0.0.1:8787/live.html) in a browser on the same machine. Only the 127.0.0.1 address works. Stop the server with Ctrl+C.
3. Choose a username (3–32 simple letters, digits or underscores) and a unique password (12–256 characters). Click Create account. Returning users choose Sign in. No recovery service.
4. Leave the built-in model selected and click Benchmark. The example should return billing. Try "My account is locked" or "The app freezes". The small English naive Bayes classifier uses three tiny training documents and returns billing, access, technical or unsure. It cannot answer general questions. It has no LLM token meter.
5. For real LLM counts, start an installed local model in Ollama (11434) or LM Studio (1234) with the OpenAI-compatible server enabled. Choose the provider, enter the exact loaded model ID and click Run request. Only use local models. Provider servers are external software. No model weights are included. Check their controls and model licenses.
6. Use Test twice for quick reuse or Benchmark for a controlled comparison. Benchmark sends two bypass requests, refreshes this exact cache entry and replays it. This consumes three actual inferences on a normal run. Review output differences. Changed sampling can change the result. Refresh history to include calls from other apps. Export JSON downloads recent metadata.
7. Open [Sandbox](http://127.0.0.1:8787/) for the separate guided simulation. The hosted static demo and opening dist/index.html directly do not run the Java gateway. Sample projections use synthetic counts and a blended rate, never live measurements.

## Integrate an application

Generate a key while signed in. Copy it once to a secret store. Replacement or revocation invalidates the old key. Never commit a key. Example for Bash:

```bash
read -rs TW_KEY
curl -i http://127.0.0.1:8787/v1/chat/completions \
  -H "Authorization: Bearer $TW_KEY" \
  -H 'Content-Type: application/json' \
  -H 'X-TW-Provider: builtin' \
  -H 'X-TW-Cache: exact' \
  -d '{"model":"ticket-v1","messages":[{"role":"user","content":"I need a refund"}]}'
```

Repeat the curl call. X-TW-Cache should move from miss to hit. Use provider ollama or studio with a local model ID for non-streaming chat. No automatic interception of other apps. The gateway accepts JSON bodies up to 64 KiB and provider responses up to 512 KiB with a 90-second timeout. Native clients use bearer authentication without a browser Origin. The UI uses an 8-hour local session. No prompt or bearer forwarding to third-party cloud endpoints is configured.

## What the numbers mean

- X-TW-Tokens counts new provider-reported total tokens, unknown if unavailable, zero on a hit. A hit returns the original response body, including its original usage and ID. Use the header or gateway history for accounting.
- Reuse is off by default. Exact compares the account, provider and raw request bytes. Refresh forces a new result. Only use for repeatable, non-sensitive, non-time-dependent requests. No semantic matching, cross-account reuse or tool caching. Do not share an account across tenants. Flush after model changes. Responses remain in an in-memory cache for reuse for up to five minutes, 64 entries globally. Expired entries are purged on subsequent requests. Concurrent misses may run twice.
- Benchmark compares two identical inputs in each condition. Fewer calls on a repeated input do not predict real traffic savings. Matching text does not prove correctness. Local compute, electricity and money savings are not measured.
- Local records live under ~/.tokenwise by default. Use TW_HOME only with a dedicated private directory. Salted password hashes, API key digests and per-user metadata persist. UI lists up to 100 recent entries from the current log, which rotates at about 1 MB with one prior segment. Prompts and responses are not written by the gateway. Your upstream server may keep its own logs. Sessions and cache clear on restart. No public hosting, TLS, multi-machine coordination, enterprise access controls or secure tenant isolation. Do not expose this server to the network.

## Tests

Run `java TokenWise.java test` for integer calculations. Stop the gateway and model servers before `python tests/gateway.py` (Python 3.10+, standard library). It uses temporary accounts, ports 8787, 11434 and 1234 and local fixture responses for both external protocols. Fixture counts are synthetic. The built-in classifier runs directly in Java. Real LLM validation requires an installed provider and a representative workload.
