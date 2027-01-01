# Installing The Crescent Lifestyle on a LAN

## What you need
- **Server:** switched on whenever staff work, with about 1 GB of free disk, running either
  - 64-bit Windows 10/11 or Windows Server 2016 or newer, or
  - 64-bit x86 Linux with systemd and glibc 2.28 or newer (for example Ubuntu 20.04, Debian 11, Fedora, RHEL 8,
    openSUSE, Arch or newer).
- **Clients:** any computer or tablet on the same network with a current web browser. For clients outside the
  network, see [Putting it on the internet](#putting-it-on-the-internet-vps-and-cloudflare-tunnel).

## Windows server
1. Run `CrescentServerSetup-1.10.1.exe` as an administrator. The installer is not code-signed, so Windows SmartScreen
   may warn: choose **More info > Run anyway**.
2. Enter the first administrator's name, email and password, and the web port (default 8080).
3. When it finishes, open **Client addresses** to see what the other computers should type.
4. Give the server a fixed IP address (DHCP reservation), stop it from sleeping, and make sure Windows treats the
   network as **Private** (the firewall rule does not open public networks).

A new install has the menu and stock list with **all quantities at zero**, and no bookings, guests, orders or staff.
Enter stock counts under Inventory, add staff to the roster and create accounts under User Management. Then train
staff with the [staff training guide](docs/training/README.md).

## Linux server
One self-contained installer, `CrescentServerSetup-1.10.1.sh` (about 35 MB), sets up the app, its MariaDB database, a
systemd service and a daily backup. Node.js 22 is inside it, so the server needs no Node.js, web server or containers.

### Before you start
| Requirement | Minimum |
|---|---|
| Processor | 64-bit x86 (`x86_64`); ARM is not supported |
| Operating system | systemd-based: Ubuntu 20.04, Debian 11, RHEL 8, Fedora, openSUSE, Arch or Manjaro, or newer |
| C library | glibc 2.28 or newer, for the bundled Node.js |
| Disk | about 1 GB free, plus room for 30 daily database backups |
| Database | MariaDB or MySQL already installed, or internet access so the installer can install MariaDB |
| Network | wired to the resort LAN, with a fixed address (a DHCP reservation on the router) |
| Access | an account that can use `sudo` |

Check the server:

```bash
uname -m                        # must print x86_64
systemctl --version | head -1   # systemd is present
ldd --version | head -1         # glibc 2.28 or newer
df -h /opt /var/lib             # at least 1 GB free
for c in tar xz ss ip runuser useradd od; do command -v "$c" >/dev/null || echo "missing: $c"; done
```

If a command is missing, install it: `sudo apt-get install -y xz-utils iproute2` on Debian or Ubuntu,
`sudo dnf install -y xz iproute` on Fedora or RHEL.

- **Arch or Manjaro:** run `sudo pacman -Syu` first. The installer's MariaDB install fails on a partly updated system.
- **MariaDB or MySQL already running:** it is used as it is, with a new `crescent` database and user. The installer
  signs in as root over the local socket. If root needs a password, put it in `/root/.my.cnf` first and run
  `sudo chmod 600 /root/.my.cnf`:
  ```ini
  [client]
  user=root
  password=YOUR-DATABASE-ROOT-PASSWORD
  ```
- **Firewall:** if `ufw` or `firewalld` is active, the web port is opened to private network addresses only
  (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16). Otherwise no rules are changed, so on a server with a public address,
  block the port from the internet yourself. To serve clients over the internet, see
  [Putting it on the internet](#putting-it-on-the-internet-vps-and-cloudflare-tunnel).

### Install
1. Copy the installer and its checksum file to the server:
   ```bash
   scp release/CrescentServerSetup-1.10.1.sh release/SHA256SUMS.txt you@server:~/
   ```
2. On the server, check the file. It must print `./CrescentServerSetup-1.10.1.sh: OK`; anything else means a damaged
   copy, so copy it again.
   ```bash
   cd ~ && sha256sum -c --ignore-missing SHA256SUMS.txt
   ```
3. Run the installer and enter the first administrator's email, name and password (8 or more characters), and the web
   port (default 8080). Add `--port 9000` to choose the port up front. A port below 1024, such as 80, also works.
   ```bash
   sudo bash CrescentServerSetup-1.10.1.sh
   ```
4. When it finishes it lists the addresses for the other computers (also saved in
   `/opt/crescent-lifestyle/Client addresses.txt`).
5. Give the server a fixed IP address (DHCP reservation) and stop it from sleeping:
   ```bash
   sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
   ```
6. Open `http://SERVER-NAME:8080` on another computer and sign in. Enter stock counts under Inventory, add staff to
   the roster, create accounts under User Management and assign a POS terminal to every Cashier and Receptionist.

The installer unpacks the app to `/opt/crescent-lifestyle`, installs MariaDB if needed (listening on 127.0.0.1 only),
creates the `crescent` database and a database user with a random password, registers the `crescent-lifestyle`
service and a daily backup timer, and waits until the app answers.

Unattended install: set `CRESCENT_ADMIN_EMAIL`, `CRESCENT_ADMIN_PASSWORD` (and `CRESCENT_ADMIN_NAME`) in root's
environment. The installer then asks nothing. Keep the password out of shell history and command lines.

### Check that it works
```bash
systemctl is-active crescent-lifestyle             # active
curl -s http://127.0.0.1:8080/api/health           # {"ok":true}
ss -ltn | grep ':8080'                             # listening on 0.0.0.0:8080
sudo crescent-backup                               # "Backup saved to ..."
```

Then open `http://SERVER-NAME:8080` from a till or reception computer and sign in.

### Running it on a large server
The installer runs the app as the `crescent-lifestyle` systemd service. It starts at boot and restarts 5 seconds after
a crash.

```bash
systemctl status crescent-lifestyle                     # is it running?
sudo systemctl restart crescent-lifestyle               # restart after a change
journalctl -u crescent-lifestyle -f                     # follow the log
systemctl list-timers crescent-lifestyle-backup.timer   # next backup
```

More cores do not make the app faster. It is one Node.js process with 10 database connections, and writes run one at a
time by design. Run a single instance, and use the server's capacity to protect the data:

- **Mirrored disks** (RAID 1 or a ZFS mirror) under `/var/lib`: the database and its backups share one disk.
- **Copy backups off the server** at 02:30 or later, from root's crontab or a systemd timer:
  `rsync -a /var/lib/crescent-lifestyle/backups/ backup-host:/srv/crescent-backups/`
- **A UPS** with automatic shutdown (`nut`, or the vendor's tool): a power cut mid-write can damage the database.
- **A bigger InnoDB buffer pool** (optional, only on a MariaDB that serves Crescent alone). The default is 128 MB.
  Check the database size, set the pool to about twice that (1G covers most resorts), then restart outside opening
  hours with `sudo systemctl restart mariadb crescent-lifestyle`.
  ```bash
  sudo mariadb -e "SELECT ROUND(SUM(data_length+index_length)/1048576) AS mb FROM information_schema.tables WHERE table_schema='crescent'"
  ```
  ```ini
  # /etc/mysql/mariadb.conf.d/zz-crescent-tuning.cnf  (Debian, Ubuntu)
  # /etc/my.cnf.d/zz-crescent-tuning.cnf              (Fedora, RHEL, openSUSE, Arch)
  [mysqld]
  innodb_buffer_pool_size=1G
  ```

On a server that also runs other services, pick a free web port with `--port` (`ss -ltn` lists the ports in use; the
installer refuses a busy one). An existing database server keeps its own settings. The printed client addresses skip
Docker and libvirt bridge interfaces.

### Linux data, backups and upgrades
| Path | Holds |
|---|---|
| `/opt/crescent-lifestyle` | the app, its Node.js, `uninstall.sh` and `Client addresses.txt`; replaced on upgrade |
| `/var/lib/crescent-lifestyle/config.json` | web port and database password (readable by root and the `crescent` service account) |
| `/var/lib/crescent-lifestyle/backups` | daily database backups, newest 30 kept, root only |
| `/usr/local/sbin/crescent-backup` | the back-up-now command |
| `/etc/systemd/system/crescent-lifestyle*` | the service, backup service and backup timer |

- A backup is made daily at 02:00 and the newest 30 are kept. `sudo crescent-backup` makes one now.
  Copy backups to another machine or drive: they are on the same disk as the database.
- Upgrade: run `sudo crescent-backup`, then the newer installer. Data and the web port are kept. Upgrading to 1.6.0
  adds a database column, so do not skip the backup.
- Reset an administrator's password: run the installer again and enter that administrator's email.
- Restore:
  ```bash
  sudo systemctl stop crescent-lifestyle
  sudo sh -c 'mariadb < /var/lib/crescent-lifestyle/backups/FILE.sql'
  sudo systemctl start crescent-lifestyle
  ```
- Uninstall with `sudo bash /opt/crescent-lifestyle/uninstall.sh`. The database, backups and MariaDB are kept.

### Linux troubleshooting
The installer stops with a plain error. Fix the cause and run it again: a rerun is safe and keeps all data.

| The installer says | Fix |
|---|---|
| only 64-bit x86 computers are supported | Use an x86_64 server; ARM is not supported. |
| the '…' command is missing | Install it (see Before you start) and run the installer again. |
| the bundled Node.js does not run here | Upgrade to a distribution with glibc 2.28 or newer. |
| MariaDB could not be installed (Arch, Manjaro) | Run `sudo pacman -Syu`, then the installer again. |
| cannot sign in to the database as root | Put the root password in `/root/.my.cnf` and run the installer again. |
| the database has networking switched off | Remove `skip-networking` from the MariaDB settings, restart MariaDB, run the installer again. |
| port … is already used by another program | Run the installer again with `--port` and a free port. |
| a database called 'crescent' already exists and belongs to something else | Move that program's database; the installer will not take it over. |
| the application did not start | Read `journalctl -u crescent-lifestyle -n 50`. |

If clients cannot connect, check that the firewall allows the port from the LAN, the server's address has not changed
and the server is awake.

### Putting it on the internet (VPS and Cloudflare Tunnel)
Use this to let clients reach the server from anywhere with a browser, for example on a rented VPS. A Cloudflare Tunnel
needs no open web ports, no certificate on the server and no changes to any other website running there: the server
makes an outbound connection to Cloudflare, which serves `https://YOUR-DOMAIN` and passes the traffic through.

| You need | Notes |
|---|---|
| A Linux VPS | Same requirements as [Before you start](#before-you-start), with SSH access as root or a `sudo` user. |
| A domain name | Any registrar. Its DNS will move to Cloudflare. |
| A free Cloudflare account | <https://dash.cloudflare.com>. The Free plan is enough. |

Cloudflare sits between the users and the server, terminates HTTPS and can see the traffic.

**1. Install Crescent on the VPS.** Follow [Install](#install), but keep the app off the public internet:
- Use a port that is free on the VPS, for example `--port 8180` (check with `ss -ltn | grep :8180`). The app listens on
  every address, so also block the port from outside. The tunnel connects from the server itself, so local traffic still
  works. On a server without `ufw` or `firewalld`:
  ```bash
  sudo iptables -I INPUT 1 -p tcp --dport 8180 -j DROP
  sudo iptables -I INPUT 1 -i lo -p tcp --dport 8180 -j ACCEPT
  ```
  These rules are lost on reboot. Put them in a small systemd service that runs before the network starts, or use your
  distribution's firewall persistence. If something else on the VPS (for example a Docker proxy) must reach the
  port, also allow its network range.
- For a first install with no questions asked, set `CRESCENT_ADMIN_EMAIL`, `CRESCENT_ADMIN_PASSWORD` and
  `CRESCENT_ADMIN_NAME` (see Unattended install above). After signing in, create your own administrator and change the
  password.
- Check that it answers: `curl -s http://127.0.0.1:8180/api/health` prints `{"ok":true}`.

**2. Put the domain on Cloudflare.**
1. In Cloudflare choose **Add a domain**, enter it and pick the Free plan.
2. At your registrar replace the domain's nameservers with the two Cloudflare shows. Wait until Cloudflare marks the
   domain **Active** (minutes to a few hours).
3. Delete any imported `A` or `AAAA` records for the name you will use (for example the root and `www`). The tunnel
   creates its own record, and Cloudflare refuses to if one is already there.

**3. Install `cloudflared` on the VPS** (Debian and Ubuntu; other systems: see Cloudflare's downloads page):
```bash
sudo mkdir -p /usr/share/keyrings
sudo curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /usr/share/keyrings/cloudflare-main.gpg
echo "deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main" |
  sudo tee /etc/apt/sources.list.d/cloudflared.list
sudo apt-get update && sudo apt-get install -y cloudflared
```

**4. Authorize the VPS to use your domain (once).**
```bash
sudo cloudflared tunnel login
```
Open the `https://dash.cloudflare.com/...` link it prints, choose your domain and authorize. The command finishes by
itself and saves a certificate in `/root/.cloudflared/cert.pem`. This certificate can manage DNS for the domain, so keep
it on the server only.

**5. Create the tunnel and point the domain at it.** Replace `YOUR-DOMAIN` with your domain:
```bash
sudo cloudflared tunnel create crescent                    # prints the tunnel ID
sudo cloudflared tunnel route dns crescent YOUR-DOMAIN
sudo cloudflared tunnel route dns crescent www.YOUR-DOMAIN   # optional
```
If it says a record already exists, delete that record in Cloudflare (step 2), or add `--overwrite-dns` to replace it.

**6. Run the tunnel as a service.** Replace `TUNNEL-ID` with the ID from step 5, and `8180` if you used another port:
```bash
sudo mkdir -p /etc/cloudflared
sudo cp /root/.cloudflared/TUNNEL-ID.json /etc/cloudflared/ && sudo chmod 600 /etc/cloudflared/TUNNEL-ID.json
sudo tee /etc/cloudflared/config.yml >/dev/null <<'EOF'
tunnel: TUNNEL-ID
credentials-file: /etc/cloudflared/TUNNEL-ID.json
ingress:
  - hostname: YOUR-DOMAIN
    service: http://127.0.0.1:8180
  - hostname: www.YOUR-DOMAIN
    service: http://127.0.0.1:8180
  - service: http_status:404
EOF
sudo cloudflared --config /etc/cloudflared/config.yml tunnel ingress validate
sudo cloudflared --config /etc/cloudflared/config.yml service install
systemctl is-active cloudflared                            # active (it also starts on boot)
```

**7. Check it.** Open `https://YOUR-DOMAIN` in a browser and sign in. From any computer:
```bash
curl -s https://YOUR-DOMAIN/api/health                     # {"ok":true}
curl -s -m 8 -o /dev/null -w '%{http_code}\n' http://YOUR-VPS-IP:8180/   # 000: the port is closed from outside
```

Good to know:
- Upgrades work as in [Linux data, backups and upgrades](#linux-data-backups-and-upgrades): run the new installer with the
  same `--port`. The tunnel is not touched.
- Another program already on the VPS is not affected, and nothing of theirs is edited. Do not add Crescent to
  another application's own web server configuration: its next deployment can overwrite your change.
- Backups are on the VPS disk. Copy them to another machine: a lost VPS takes them with it.
- To remove the tunnel: `sudo cloudflared service uninstall`, then `sudo cloudflared tunnel delete crescent`, and delete
  the domain's records in Cloudflare.
- If the browser shows a Cloudflare error (1033 or 502), check `systemctl status cloudflared` and
  `curl -s http://127.0.0.1:8180/api/health` on the VPS.

## Clients
Open `http://SERVER-NAME:8080` in a browser, or install the client. The client adds a shortcut and a small background
program (the *agent*) that keeps the app usable when the server cannot be reached; see [Working offline](#working-offline).

- **Windows:** run `CrescentClientSetup-1.10.1.exe` (about 30 MB, as it carries Node.js). Enter the server's name or IP
  address and port, or a full address such as `https://resort.example.com` for a server on the internet.
- **Linux:** run `bash CrescentClientSetup-1.10.1.sh` and enter the server when asked (or pass
  `--server 192.168.1.10 --port 8080`, or `--server https://resort.example.com`). Use `sudo` to install for every user.
  `--agent-port N` changes the computer's own port (default 8787). `--uninstall` removes it.

Open the app from the shortcut once while the server is on, so this computer saves a copy of it.

### Working offline
The shortcut opens the app through the agent, which listens on this computer only (`127.0.0.1`, port 8787) and
passes everything on to the server. When the server cannot be reached (power cut, network down, server restarting) the
agent keeps the app going from the copy it saved.

| Works offline | Needs the server |
|---|---|
| Selling at a till that was already open, in any currency, including Entrance Gate tickets and receipts | Opening a till |
| Closing a till (the Z-report is provisional until the server confirms it) | Charging a meal to a guest's room or a customer account, taking payment for a stay |
| Signing in again, for people who signed in on this computer while connected (up to 7 days ago) | Voids and returns, bookings, goods receiving, staff, settings, users and passwords |
| Looking at the stock, menus, bookings and ledger as the server last sent them | Anything another computer changed after the connection dropped |

- A banner says **Working offline** and how many changes are waiting. Sales, stock sold and till closes are saved on
  this computer's disk, so they survive closing the window or restarting the computer.
- When the server is reachable again the agent sends them in the order they happened, then the screen refreshes. This
  also happens in the background, before anyone opens the app. Each sale is sent once only, even if the connection
  fails halfway.
- The first time someone signs in on a client while connected, the server enrols the computer. An administrator sees
  it under **User Management, Client computers** and can **Remove** a lost or sold computer. A removed computer cannot
  send sales until someone signs in on it while connected.
- A sale is **never refused** when it arrives late, because the customer has already paid. If it does not match the
  server's rules (the till was closed meanwhile, the account was suspended, or stock ran out and is set to 0) it is
  recorded and marked **Offline · check** in Sales, with the reason, and an *Offline Sales Synced* entry is written to
  the audit log. Managers should check these.
- Saved data is in `~/.local/share/crescent-client/data` (Linux) or `%LOCALAPPDATA%\Crescent Lifestyle Client`
  (Windows), per person. It holds sales not yet sent, a copy of the data and a salted check of each person's password
  (not the password). Uninstalling keeps it, so unsent sales are not lost; on Linux `--uninstall --purge` deletes it.
- Upgrade the clients when the server is upgraded to a new minor version (for example 1.6 to 1.7), so the agent and
  the server agree. The app itself always comes from the server, so it is never older than the server.

## Receipt printer (POS-80C, 80mm)

Set this up once on each till computer:

1. Connect the printer, install the driver supplied with it and make it the default printer.
2. In the printer's preferences choose the 80mm paper size (often listed as 80 x 297mm or 72mm) and turn on cutting after each document if offered.
3. In the app, complete a sale and press **Print receipt**. In the browser's print window set **Margins** to None, **Scale** to 100% and untick **Headers and footers**. The browser remembers these.

## Windows data, backups and upgrades
- Everything is under `C:\ProgramData\CrescentLifestyle` (database, settings, logs, backups).
- A backup is made daily at 02:00 and the newest 30 are kept. **Back up database** on the Start menu makes one now.
  Copy backups to another machine or drive: they are on the same disk as the database.
- Restore (administrator command prompt; the password is in `db-root.txt`):
  `"C:\Program Files\Crescent Lifestyle\mysql\bin\mysql.exe" --port=3307 --protocol=tcp -u root -p -e "source C:/ProgramData/CrescentLifestyle/backups/FILE.sql"`
- To upgrade, run a newer server installer. Data is kept. It can also reset an administrator's password.
- Uninstalling keeps the data folder.

## Training staff
The [staff training guide](docs/training/README.md) walks a trainer through every part of the app, with screenshots
and step-by-step instructions for each role, a practice day, sign-off checklists and answers to common problems. Train
on a separate training server, set up as above on a spare computer, so practice sales never mix with real takings.

## Good to know
- Traffic on the network is plain HTTP. Use a trusted, password-protected network (not guest Wi-Fi), and do not
  expose the port to the internet.
- MySQL listens only on the server itself (port 3307).
- MySQL Community Server is GPL-licensed. Check its terms before selling or redistributing the installer.
- Cashiers and Receptionists can only use the POS terminals assigned to them in **User Management**. After
  upgrading from a version without this, assign terminals to your Receptionists before their next shift.

## Troubleshooting
On Windows, logs are in `C:\ProgramData\CrescentLifestyle\logs`: `setup.log`, `server.log`, `mysql.log`.
On Linux, read `journalctl -u crescent-lifestyle`; installer errors and their fixes are under Linux troubleshooting.

## For developers
- Build the installers (on Linux): `npm run build:installer`; output goes to `release/`.
  `bash installer/build-linux-server.sh` builds only the Linux server installer.
- Develop locally against a MySQL or MariaDB database: set `DB_PASSWORD` (and `DB_HOST`, `DB_PORT`, `DB_USER`,
  `DB_NAME` if different), run `npm run server`, then `npm run dev` in a second terminal.
- Create the first account: set `CRESCENT_ADMIN_EMAIL` and `CRESCENT_ADMIN_PASSWORD`, then `npm run server -- admin`.
