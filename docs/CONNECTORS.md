# Connectors

Connect Azure DevOps or Jira Cloud, and start an item from your own work items. You sign in yourself, in your browser. You update the work items in Azure DevOps or Jira yourself.

## Azure DevOps
**Sign in**
1. Open a terminal and type `az --version`. If it is not found, install the Azure CLI (`winget install -e --id Microsoft.AzureCLI`, or https://aka.ms/installazurecliwindows) and open a new terminal.
2. Type `az login`. Without an Azure subscription, type `az login --allow-no-subscriptions`.
3. Choose your company account in the browser. If the terminal asks for a subscription, press Enter.

**Connect your project**
1. Run `/orchestrifly:work-item`, choose your project, type `connect` and choose Azure DevOps.
2. Give the organization name (the part after `dev.azure.com/`) and the project name.
3. Choose which work item types you want to use, and a lane for each: CR, Fix (Bug or Defect), Query, Ad-Hoc or Not used.
4. Confirm which states mean "started" and "done".

**Sign out:** `az logout`.

## Jira Cloud
Jira Server and Data Center are not supported yet.

**Sign in**
1. Open a terminal and type `acli --version`. If it is not found, [install acli](https://developer.atlassian.com/cloud/acli/guides/install-acli/), the Atlassian command line, and open a new terminal.
2. Type `acli jira auth login --web`, then choose your site and account in the browser.
3. To check, type `acli jira auth status`.

**Connect your project**
1. Run `/orchestrifly:work-item`, choose your project, type `connect` and choose Jira Cloud.
2. Give your site (for example `acme.atlassian.net`) and the project key (for example `SHOP`).
3. Choose the types, a lane for each, and the statuses, as above.

**Sign out:** `acli jira auth logout`.

## Start an item
Start a new item and choose **Pick from my Azure DevOps items** or **Pick from my Jira items**, or enter the number or key. You see your own open items, up to 20 of a type. Read the text, then use it as the request. Pictures come along from Azure DevOps. From Jira, save the pictures you need into the `attachments` folder of the request yourself.

## Problems
| Problem | What to do |
|:--|:--|
| "az" or "acli" is not recognized | Install it, then open a new terminal. |
| You are not signed in | Sign in as above, then tell the plugin you are done. |
| 401, 403 or "not authorized" | You may have used the wrong account. Sign out, then sign in with your company account. |
| Your project is missing | Check the spelling of the organization or site, and that your account can open the project. |
| Your company uses another directory | Ask your administrator for the tenant ID and type `az login --tenant <ID>`. |
| "This item is not assigned to you" | Ask the team to assign it to you, or choose another item. |
| A type is missing | Run `/orchestrifly:init`, choose "Check or upgrade a project", and read the types again. |

Please do not paste a token or a password into the chat.
