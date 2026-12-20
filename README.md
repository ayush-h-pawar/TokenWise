# TokenWise

Interactive AI workflow cost simulator and local Java sandbox. Developed by Ayush Pawar.

## Quick start

Download the repository ZIP, extract it and open dist/index.html in a browser. Launch interactive demo walks through a sample batch. No API keys, build step or CDN required.

For the local API, open a terminal in the extracted folder with JDK 21 installed.

    java TokenWise.java test
    java TokenWise.java

Visit http://127.0.0.1:8787 and open Trace lab. Enter comma-separated nonnegative integer amounts and choose Calculate in Java. The local-only server accepts same-origin POST requests with the X-TokenWise header set to local. Stop with Ctrl+C.

Optional inference requires a local model server. Start Ollama on port 11434 with llama3.2:1b available, or set TW_MODEL to an installed model before starting Java. For a local OpenAI-compatible chat server on port 1234 set TW_PROTOCOL to chat and TW_MODEL to its model ID. Run local model sends the prompt to that server. Use local models only and check the model license before commercial use. No hosted API credentials are required. Do not expose this development server to the network.

## Data and evaluation

The simulator uses generated documents and illustrative per-stage token formulas. All three presets use one six-stage pipeline with different amounts. Exact matches test a deterministic total and item count, not real LLM accuracy. Toggle reuse, arithmetic and formatting, or prompt trimming in Optimizer. Select a chart bar to inspect the calculation. Inject a mismatch under Quality checks. Budget multiplies average tokens by volume and a single editable INR rate per million tokens. Report exports contain synthetic data only.

Trace lab accepts a JSON array such as
```json
[{"key":"invoice-v1-a","tokens":420},{"key":"invoice-v1-a","tokens":420}]
```
Use opaque scoped keys. The parser counts token totals and repeated keys in memory. Repeated calls are review candidates, not guaranteed savings. Never paste credentials or sensitive data.

## Scope

Static HTML, JavaScript and CSS with optional JDK HTTP service. To host just the simulation, serve dist as static files. No external dependencies. This prototype has no multi-user authentication, persistent audit log, semantic caching, real traffic interception, automated deployment of rules or budget enforcement. The simulation does not call live models. Local generation is separate from the simulation.
