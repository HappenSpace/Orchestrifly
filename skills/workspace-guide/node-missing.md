# Node.js is missing
When `node --version` fails, or a `node` command of the plugin fails because the program is not found:
1. Say in two lines what it is for: "Node.js is a free program that runs the scripts of this plugin, for example the
   numbering of your items and the build step. Please install it first."
2. Ask: **Install it for me (Recommended) / Show me the steps / Later**.
   - **Install it for me:** show the one command first, then run it. Windows: `winget install -e --id OpenJS.NodeJS.LTS`. macOS:
     `brew install node` when Homebrew is there. Linux: the system's own package manager. If the installer is not there, asks for
     administrator rights you do not have, or fails: say so, do not try other ways around it, and show the steps.
   - **Show me the steps:** open nodejs.org, download the version marked LTS, run it and keep the suggested choices.
   - **The company blocks it:** write a short text the user can send to the IT team: what is needed (Node.js LTS, from nodejs.org), what for, and
     that it runs only on this computer.
3. After it is installed: close and reopen the editor or the terminal, start a new chat and run the same command again. Check with
   `node --version` before you go on.
4. **Later:** setup and items need the scripts, so stop here in one friendly line and say how to come back.
