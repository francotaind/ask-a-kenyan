try { localStorage.removeItem('aak_cart'); } catch {}
    const p = new URLSearchParams(location.search);
    const sid = p.get('session_id');
    if (sid) {
      fetch('/api/checkout/stripe/session/' + encodeURIComponent(sid)).then(r => r.ok ? r.json() : null).then(d => {
        if (!d) return;
        const total = new Intl.NumberFormat(undefined, { style: 'currency', currency: d.currency }).format(d.total);
        document.getElementById('detail').textContent =
          d.status === 'paid' ? `We received ${total}. A receipt is on its way to ${d.email}.`
          : `Your payment of ${total} is processing. We'll email ${d.email} once it clears.`;
      });
    } else if (p.get('paypal')) {
      document.getElementById('detail').textContent = 'PayPal order ' + p.get('paypal') + ' is confirmed.';
    }
