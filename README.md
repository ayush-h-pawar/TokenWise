# TokenWise 5 • experimental cloud chat and SDK optimization

The hosted dashboard tracks successful Groq and Gemini requests. No cloud credentials are included. Use a personal dashboard key and a separate provider key only on a trusted server. Calling chat sends your provider key through TokenWise to the selected endpoint and may incur charges. There is no free-tier guarantee. For zero spend use the built-in classifier or local models. Do not send sensitive material. Provider timeouts and incomplete responses may still incur charges.

    import {TokenWise, Optimizer, compactJson} from './sdk.mjs'
    const client = new TokenWise()
    // Only after configuring and checking your own quota
    const chat = input => client.chat(input, {
      provider: 'groq', // or gemini
      model: process.env.MODEL_ID,
      providerKey: process.env.PROVIDER_KEY
    })

Use compactJson only on layout-independent JSON. The SDK supports adaptive selection across authorized candidate functions. Each candidate takes text and returns {output,tokens,route}. It tries untested models first, then favors validated responses using observed token count and latency. Failure of validation may invoke another provider. A thrown error stops execution. This can increase cost. Never include providers without permission to share the input.

    const engine = new Optimizer({
      models: [localModel, anotherLocalModel],
      authorize: () => client.gateway('check', {}),
      embed: localEmbeddingFunction,
      validate: (input, output) => expectedAnswers.get(input) === output
    })
    await engine.run('Capital of France?', {reuse:true})

Provide your own functions and trusted expectedAnswers map. Use a fresh instance for each user, task and knowledge revision. A 60-second in-memory cache checks cosine similarity and revalidates each output. Use only for non-sensitive, repeatable questions. The memory cache is SDK-side and is not shared across processes. The deployment does not include an embedding model. SDK cached hits skip cloud model calls, so dashboard totals exclude them. The hosted 60-event per minute organization check for chat is approximate, not a hard spending cap.

## Reproducible engineering checks • 22 December 2026

- node tests/team.mjs uses isolated SQLite, mock cloud providers and test vectors. It tests permission denial before reuse, false-match rejection, organization isolation and removal. Real provider credentials were unavailable.
- python tests/load.py against Spring Boot on loopback, disposable TW_HOME, built-in classifier only. 240 requests per run, concurrency 1 / 8 / 24 yielded 628 / 1531 / 1604 requests per second with p95 3.3 / 10.9 / 27.4 ms. This is not production capacity.
- python tests/model.py with llama.cpp b6500, SmolLM2-135M-Instruct Q4_K_M on port 1234, alias smol. Six geography prompts, two phrasings each. Total provider tokens 264 vs 180. Both had 0/6 exact city-only responses. No quality-preserving savings claim. No paid invoice, independent audit or commercial workload validation.

# TokenWise • customer workspace

[Open dashboard](https://tokenwise-ayush-2791.tidybaton.chatgpt.site/dashboard) and sign in with ChatGPT. Accept a pending invitation before creating a company. Each account belongs to one organization. Invites match sign-in email and expire in seven days. Owners share the dashboard link manually, cancel invitations and remove employees. Removal invalidates that employee's key. All members see shared activity counts. Hosted history stores route and time, not raw prompts. The server stores membership email and key digests.

## Customer SDK

Download sdk.mjs next to your Node 20+ server code. Generate a personal key in Dashboard and set TOKENWISE_KEY privately in the server environment. Never ship it to the browser. Rotation invalidates the previous key.

    import { TokenWise } from './sdk.mjs'
    const client = new TokenWise()
    console.log(await client.run('/sum 20,30'))
    console.log(await client.run('My account is locked'))

Run node tests/team.mjs with Node 24 from the repository root for SQLite integration tests. Hosted setup needs the platform sign-in headers from a trusted proxy, a DB binding and cloud/drizzle migrations. Never trust client-supplied identity headers when self-hosting. The hosted SDK supports integer addition and ticket classification. It does not connect to local Java accounts or commercial LLMs. The public sandbox is separate.

# TokenWise 3 • Java AI gateway and public routing demo

Developed by Ayush Pawar

[Open the public app](https://tokenwise-ayush-2791.tidybaton.chatgpt.site/#online) · [Download the project](https://github.com/ayush-h-pawar/TokenWise/archive/refs/heads/main.zip)

## Choose a deployment

The public backend provides POST /api/run with JSON input {"input":"/sum 20,30"} or a short English support ticket. This stateless JavaScript Worker runs classification or integer addition. Keep personal information out of the public demo. The guided dashboard is a simulation. No public access to user accounts, local files or model servers. Build Worker source with Python 3 using the command below. Deploy the resulting ES module separately.

    python cloud/build.py > worker.mjs

The full gateway runs locally with Java 21. For Spring Boot use Maven 3.9+ from the repository root. The jar reads dist from this working directory. Keep the bind address and port unchanged. Run one launcher at a time.

    mvn package
    java -jar target/gateway-3.0.0.jar

The standalone Java launcher below needs no Maven. Both use the same policies, accounts, API and history. Neither is hardened for public network exposure.

## Optimization controls

Select Auto in the local gateway. Enter /sum 120,340,500 to run bounded nonnegative integer arithmetic in Java, or /ticket followed by an English ticket to run the classifier. Plain prompts go to the selected local server. Set TW_SMALL_MODEL before startup to route prompts under 300 characters to a smaller model installed on that server. This is a length heuristic. Auto accepts only one user message and a simple non-streaming body. Explicit provider mode allows richer chat bodies.

- X-TW-Provider auto uses X-TW-Local studio or ollama. Provide a valid model ID even for commands.
- X-TW-Compress on strips a small set of polite introductions and repeated spaces in simple prose. Test the result against the original. Characters removed are not tokens saved.
- X-TW-Cache intent maps limited synonyms and word order to a canonical ticket. For example refund and reimbursement share a key. Designed only for the built-in bag-of-words classifier. No general embedding-based cache. Use exact for chat.
- X-TW-Agent identifies a run. The fifth identical processed request in 30 seconds gets HTTP 429. Use a unique ID per run. This does not detect loops with changing inputs.
- Set Expected answer to check trimmed exact equality against a known answer, including live model outputs. Benchmark also compares replay consistency. Review mismatches manually. No automated factual verification.
- Run the integration suite against Spring Boot with TW_TEST_BOOT=1 after packaging. It uses fake external servers. The separate live run below used real local weights.

## Single-prompt experiment • 21 December 2026

Spring Boot, llama.cpp build 6500 serving SmolLM2-135M-Instruct Q4_K_M as smol on port 1234. The studio adapter was used. This was not an LM Studio or Ollama application test.

Prompt used for all calls

> Could you please answer with just one word. What is the capital of France?

| Condition | New provider tokens |
| --- | ---: |
| Two uncached calls | 33 + 33 |
| Refresh then exact reuse | 32 + 0 |
| One separately compressed call | 57 |

The hit skipped one model call. The original and refreshed answers differed in punctuation, and both failed the one-word instruction. Removing 17 characters led to a longer reply. Sampling was uncontrolled. Do not extrapolate these numbers to production or claim verified financial savings.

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
