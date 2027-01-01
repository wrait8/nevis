# Local chat (Node only, no packages)

Termux:
    pkg install nodejs unzip
    unzip chat-app.zip && cd chat-app
    npm start

Open http://localhost:3000. Others on the same Wi-Fi use the address the server prints.
Sign up with the invite code from the terminal. Run `termux-wake-lock` so Android keeps it alive.

Data is in `data/` (back up that folder). No encryption: traffic is plain HTTP, and whoever runs
the server can read messages. Use it on a network you trust, not the open internet. No calls.
