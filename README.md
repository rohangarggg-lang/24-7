# MineHost Survival SMP

Automated Minecraft Java (PaperMC) server repository generated and managed by **MineHost GitHub**.

## Server Specifications
- **Software**: PaperMC 1.21.4
- **Memory Target**: 12288 MB (within Ubuntu GitHub-hosted runner limits)
- **Max Players**: 10
- **Authentication Mode**: Cracked Java Enabled (`online-mode=false`)
- **Bedrock Crossplay**: GeyserMC (UDP 19132) + Floodgate
- **Max Session Runtime**: 330 minutes (strictly under GitHub Actions' 6-hour hard job cap)

## Important Limits & Networking
- **Not Permanent Hosting**: GitHub Actions runners terminate after a maximum of 6 hours per job. Restart a new session from MineHost GitHub when needed.
- **Public Networking**: GitHub Actions runners do **not** expose public inbound TCP 25565 or UDP 19132 ports directly. MineHost defaults to **Pinggy (Zero-Setup, Zero-VPN, Zero-Card)** which auto-opens public UDP + TCP tunnels with no account or secrets needed (optional alternatives: Tailscale or playit.gg).
