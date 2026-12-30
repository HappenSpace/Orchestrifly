# Signing in to Azure DevOps (step by step)

Show this guide in plain words, one step at a time if the user prefers, whenever `ado.js check` says `az-missing`, `not-signed-in` or `project-not-reachable`, whenever a call says "not signed in", and when the user asks. Fill in the organization name in the last command so the user can copy it. The user does every step themselves: you never ask for, read, print or store a password or token.

## Before you start
You need the Azure CLI (the program `az`). To check, open PowerShell and type `az --version`. If Windows says "az is not recognized", install it: type `winget install -e --id Microsoft.AzureCLI`, press Enter, wait until it finishes, then close PowerShell and open it again. (Or download it from https://aka.ms/installazurecliwindows.)

## Open a terminal
1. Press the Windows key, type `PowerShell`, press Enter. (Or in VS Code: menu Terminal, then New Terminal.)
2. You see a line that ends with `>`. That is where you type.

## Step 1: sign in
1. Type `az login` and press Enter. If your company account has no Azure subscription (common when you only use Azure DevOps), type `az login --allow-no-subscriptions` instead.
2. A browser window opens. Choose your **company account** (the one you use for Azure DevOps) and approve.
3. Go back to the terminal. It prints some text about your account. You do not need to copy or send it.
4. If it asks "Select a subscription and tenant (Type a number or Enter for no changes)", just press **Enter**.

## How to read the messages
- Lines that say "guest user account is disabled" or "you must use multi-factor authentication" for another company's name are about other directories where you are only a guest. You can ignore them unless your Azure DevOps organization belongs to that directory.
- "N/A (tenant level account)" is normal: you have no Azure subscription, only Azure DevOps.

## Step 2: check that Azure DevOps works
Type this on one line (the organization name is the part after `dev.azure.com/` in your browser address bar) and press Enter:

`az rest --method get --url "https://dev.azure.com/<ORGANIZATION>/_apis/projects?api-version=7.1" --resource 499b84ac-1321-427f-aa17-267ca6975798 --query "value[].name" -o tsv`

Expected: your project names, one per line. If your project is in the list, you are done: tell me and I continue.

## If something goes wrong
- **"az is not recognized":** close the terminal, open a new one and try again. If it still fails, install the Azure CLI (see "Before you start").
- **An error with 401 or 403, or "not authorized":** you may have signed in with the wrong account. Type `az logout`, then `az login` again with your company account.
- **The browser says you need multi-factor sign-in:** complete it in the browser, then type `az login` again.
- **The list is empty or your project is missing:** the organization name may be wrong, or your account has no access to it. Check the name in the browser address bar.
- **Your Azure DevOps belongs to a different company directory:** in Azure DevOps open Organization settings, then Microsoft Entra: it shows the directory. Ask your administrator for its tenant ID and type `az login --tenant <that ID>`.
- Never paste a token or a password into the chat. Project names and error messages are safe to share.
