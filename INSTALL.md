# Installing The Crescent Lifestyle on a LAN

## What you need
- **Server:** switched on whenever staff work, with about 1 GB of free disk, running either
  - 64-bit Windows 10/11 or Windows Server 2016 or newer, or
  - 64-bit x86 Linux with systemd (for example Ubuntu 20.04, Debian 11, Fedora, RHEL 8, openSUSE, Arch or newer).
- **Clients:** any computer or tablet on the same network with a current web browser.

## Windows server
1. Run `CrescentServerSetup-1.5.0.exe` as an administrator. The installer is not code-signed, so Windows SmartScreen
   may warn: choose **More info > Run anyway**.
2. Enter the first administrator's name, email and password, and the web port (default 8080).
3. When it finishes, open **Client addresses** to see what the other computers should type.
4. Give the server a fixed IP address (DHCP reservation), stop it from sleeping, and make sure Windows treats the
   network as **Private** (the firewall rule does not open public networks).

A new install has the menu and stock list with **all quantities at zero**, and no bookings, guests, orders or staff.
Enter stock counts under Inventory, add staff to the roster and create accounts under User Management.

## Linux server
1. Copy `CrescentServerSetup-1.5.0.sh` to the server and run `sudo bash CrescentServerSetup-1.5.0.sh`.
2. Enter the first administrator's email, name and password, and the web port (default 8080).
3. When it finishes it lists the addresses for the other computers (also saved in
   `/opt/crescent-lifestyle/Client addresses.txt`).
4. Give the server a fixed IP address (DHCP reservation) and stop it from sleeping.

Node.js is inside the installer. MariaDB comes from your distribution, so the first install needs an internet
connection unless MariaDB or MySQL is already there. An existing database server is used as it is, with a new
`crescent` database. If `ufw` or `firewalld` is active, the web port is opened to private network addresses only.

- Settings and backups are in `/var/lib/crescent-lifestyle`. Logs: `journalctl -u crescent-lifestyle`.
- A backup is made daily at 02:00 and the newest 30 are kept. `sudo crescent-backup` makes one now.
  Copy backups to another machine or drive.
- Restore: `sudo sh -c 'mariadb < /var/lib/crescent-lifestyle/backups/FILE.sql'`
- To upgrade, run a newer installer. Data is kept. It can also reset an administrator's password.
- Uninstall with `sudo bash /opt/crescent-lifestyle/uninstall.sh`. The database and backups are kept.
- Unattended install: set `CRESCENT_ADMIN_EMAIL`, `CRESCENT_ADMIN_PASSWORD` (and `CRESCENT_ADMIN_NAME`)
  in root's environment.

## Clients
Open `http://SERVER-NAME:8080` in a browser, or install a shortcut:

- **Windows:** run `CrescentClientSetup-1.5.0.exe`.
- **Linux:** run `bash CrescentClientSetup-1.5.0.sh` and enter the server when asked (or pass
  `--server 192.168.1.10 --port 8080`). Use `sudo` to install for every user. `--uninstall` removes it.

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

## Good to know
- Traffic on the network is plain HTTP. Use a trusted, password-protected network (not guest Wi-Fi), and do not
  expose the port to the internet.
- MySQL listens only on the server itself (port 3307).
- MySQL Community Server is GPL-licensed. Check its terms before selling or redistributing the installer.
- Cashiers and Receptionists can only use the POS terminals assigned to them in **User Management**. After
  upgrading from a version without this, assign terminals to your Receptionists before their next shift.

## Troubleshooting
On Windows, logs are in `C:\ProgramData\CrescentLifestyle\logs`: `setup.log`, `server.log`, `mysql.log`.

## For developers
- Build the installers (on Linux): `npm run build:installer`; output goes to `release/`.
  `bash installer/build-linux-server.sh` builds only the Linux server installer.
- Develop locally against a MySQL or MariaDB database: set `DB_PASSWORD` (and `DB_HOST`, `DB_PORT`, `DB_USER`,
  `DB_NAME` if different), run `npm run server`, then `npm run dev` in a second terminal.
- Create the first account: set `CRESCENT_ADMIN_EMAIL` and `CRESCENT_ADMIN_PASSWORD`, then `npm run server -- admin`.
