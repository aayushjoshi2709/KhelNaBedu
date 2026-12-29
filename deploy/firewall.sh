#!/bin/sh
# Turns on the server's firewall. From the internet only SSH, the website and the
# voice relay can be reached; everything else, Kubernetes' own ports included, is
# closed. Run as root on the server (bootstrap.sh does), or from your computer:
#   ssh root@SERVER 'sh -s' < deploy/firewall.sh
# Safe to run again. To turn it off: ufw disable
set -eu

command -v ufw >/dev/null || apt-get install -y ufw </dev/null # stdin is this script over ssh

# Two things ufw's own rules do not cover here. ufw runs this file when it starts
# and stops.
[ -e /etc/ufw/after.init.orig ] || cp -p /etc/ufw/after.init /etc/ufw/after.init.orig 2>/dev/null || true
cat > /etc/ufw/after.init <<'EOF'
#!/bin/sh
# Written by deploy/firewall.sh.
#  1. Kubernetes also serves the website on "node ports" (30000-32767), which
#     ufw does not see: close them from outside.
#  2. Port 8472 (flannel) has no login, and ufw lets the server talk to itself,
#     which includes the voice relay sending to it. Drop it from everywhere: one
#     node needs none of it. Allow the other node here before adding a second.
set -e
for ipt in iptables ip6tables; do
  for rule in "-i e+ -p tcp --dport 30000:32767 -m conntrack --ctstate NEW" \
              "-p udp --dport 8472 -m addrtype --dst-type LOCAL"; do
    case "$1" in
      start) $ipt -t mangle -C PREROUTING $rule -j DROP 2>/dev/null || $ipt -t mangle -A PREROUTING $rule -j DROP ;;
      stop) while $ipt -t mangle -D PREROUTING $rule -j DROP 2>/dev/null; do :; done ;;
    esac
  done
done
EOF
chmod 750 /etc/ufw/after.init

ufw default deny incoming
ufw default allow outgoing
# Leave forwarding as it is: Kubernetes has its own rules for it.
if iptables -S FORWARD | grep -qx -- '-P FORWARD ACCEPT'; then
  ufw default allow routed
else
  ufw default deny routed
fi

# Whatever port SSH really listens on, so that this cannot lock you out.
ssh_ports=$(sshd -T 2>/dev/null | awk '$1 == "port" { print $2 }')
for port in ${ssh_ports:-22}; do ufw allow "$port/tcp" comment 'SSH'; done
ufw allow 80/tcp comment 'website'
ufw allow 443/tcp comment 'website'
ufw allow 3478 comment 'voice relay'
ufw allow 49160:49200/udp comment 'voice relay audio'
ufw allow in on cni0 comment 'Kubernetes pods to this server'
ufw --force enable

# k3s rewrites the firewall table now and then, and can put an older copy back
# while ufw is loading. Make sure the rules really are in place.
loaded() {
  for ipt in iptables ip6tables; do
    $ipt -S INPUT | grep -qx -- '-P INPUT DROP' && $ipt -S INPUT | grep -q ufw-before-input || return 1
  done
}
for try in 1 2 3; do loaded && break; sleep 5; ufw reload; done
loaded || { echo "the firewall rules did not stay in place: run this again" >&2; exit 1; }
ufw status
