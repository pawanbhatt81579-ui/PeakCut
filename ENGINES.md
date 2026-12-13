# PeakCut engine setup on Windows

The optional adapters run one engine at a time from Local studio. They call upstream command-line programs. Each engine keeps its own repository, license, configuration and Python environment. The installer fetches the commits listed in [studio/engines.py](studio/engines.py) and installs upstream dependencies, which may change over time. Review the upstream projects before installing. Allow space for several copies of PyTorch and downloaded models.

Use Git, Python 3.11 with the Windows py launcher, and FFmpeg with ffprobe on PATH. In PowerShell, for a new checkout only, run

```powershell
git clone --branch codex/peakcut-2-studio https://github.com/pawanbhatt81579-ui/PeakCut.git E:\PeakCut\app
Set-Location E:\PeakCut\app
.\start-e.cmd engines
.\start-e.cmd
```

For an existing checkout on this branch, skip the clone. The launcher uses E:\PeakCut\runtime for PeakCut. Engine files live under E:\PeakCut\engines. The setup directs temporary files and model caches there. Browser downloads, system tools and independently running services such as Ollama have their own storage settings. Choose E: for exports and configure external model storage before downloading models.

Open Local studio → Generate with five engines on localhost in single-user mode. Use only content you can process. Review each engine's settings before running it. Local execution can still send content to cloud providers. Keep keys in the engine's own local .env, never in Git. PeakCut does not forward its AI credentials.

| Engine | Input and setup |
| --- | --- |
| [Clips Kitty](https://github.com/ColinGPT9/clips-studio) | YouTube link. Configure kitty/src/config/settings.yaml and keep the default data directory. |
| [ClipMint](https://github.com/kleZ799/clipmint) | YouTube link. Configure mint/src/.env for local mode and your LLM provider. |
| [Chopify](https://github.com/mehbul/chopify) | YouTube link. Optional semantic search requires Ollama with nomic-embed-text. |
| [OpenShorts](https://github.com/mutonby/openshorts) | YouTube link. Uses the vertical CLI. Some analyses need GEMINI_API_KEY in open/src/.env. |
| [PurffleShorts](https://github.com/Chamanrajragu/purffle-shorts) | Story topic. Configure purffle/src/.env for an LLM and stock media. Publishing is disabled for this command. |

Choose Generate. Recent jobs appear in the panel. Use Edit beside a video to open it in the current editor. Check captions and trim range before exporting. Logs and metadata are in E:\PeakCut\runs under the job ID. Logs may contain private information. Clips Kitty keeps its videos in its own data/clips directory. A server restart interrupts job tracking. Check the log before retrying.

## Verification

Run `py -3.11 -m unittest discover -s tests -p test_engines.py` for mocked adapter tests. They do not exercise upstream ML models. Before merging, run the PeakCut test suite and render a permitted video with each clipping engine plus a short topic with PurffleShorts. Confirm each result opens, plays with audio, and exports from the editor. The adapters cover these workflows only. Upstream desktop apps, account systems, cloud billing and publishing pipelines are separate.
