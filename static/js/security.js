/* ==========================================================================
   Helpers de segurança do front-end (ONG Amor Animal Marília)

   - Escapa texto/atributos antes de montar HTML.
   - Valida URLs antes de usá-las em href/src.
   - Mascara dados pessoais (LGPD) em telas/PDFs públicos.
   - Detecta o modo administrador pelo token local (mesma regra do header).

   Este arquivo não substitui validação/autorização no servidor: ele apenas
   reduz a exposição de dados e falhas de XSS no navegador.
   ========================================================================== */
(function (global) {
  'use strict';

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttr(value) {
    return escapeHtml(value);
  }

  /**
   * Normaliza e valida uma URL.
   * Por padrão aceita http(s), mailto, tel, caminhos relativos e âncoras.
   * data: só é aceito para imagens quando `allowDataImage` for true.
   */
  function safeUrl(value, options) {
    options = options || {};
    if (value === null || value === undefined) return '';
    var url = String(value).trim();
    if (!url) return '';

    // Controle/nova linha em URL é usado para burlar filtros de esquema.
    if (/[\u0000-\u001F\u007F\u2028\u2029]/.test(url)) return '';

    var scheme = url.match(/^([a-z][a-z0-9+.-]*):/i);
    if (scheme) {
      var proto = scheme[1].toLowerCase();
      if (proto === 'http' || proto === 'https' || proto === 'mailto' || proto === 'tel') {
        return url;
      }
      if (proto === 'data') {
        if (!options.allowDataImage) return '';
        return /^data:image\/(?:png|jpe?g|gif|webp|bmp|svg\+xml);base64,[a-z0-9+/=\s]+$/i.test(url) ? url : '';
      }
      return '';
    }

    // URL relativa, protocolo-relativa ou âncora.
    if (url.indexOf('//') === 0) return url;
    return url;
  }

  function onlyDigits(value) {
    return String(value === null || value === undefined ? '' : value).replace(/\D+/g, '');
  }

  function maskCpf(value) {
    var digits = onlyDigits(value);
    if (!digits) return '';
    if (digits.length === 11) return '***.***.***-' + digits.slice(-2);
    return '***.***.***-**';
  }

  function maskCnpj(value) {
    var digits = onlyDigits(value);
    if (!digits) return '';
    if (digits.length === 14) return '**.***.***/****-' + digits.slice(-2);
    return '**.***.***/****-**';
  }

  function maskPhone(value) {
    var digits = onlyDigits(value);
    if (!digits) return '';
    if (digits.length >= 10) {
      return '(' + digits.slice(0, 2) + ') *****-' + digits.slice(-4);
    }
    return '*****-****';
  }

  function maskCep(value) {
    var digits = onlyDigits(value);
    if (!digits) return '';
    if (digits.length === 8) return digits.slice(0, 2) + '.***-***';
    return '*****-***';
  }

  function maskEmail(value) {
    var email = String(value === null || value === undefined ? '' : value).trim();
    if (!email) return '';
    var at = email.indexOf('@');
    if (at < 1) return '***';
    return email.charAt(0) + '***' + email.slice(at);
  }

  function maskName(value) {
    var name = String(value === null || value === undefined ? '' : value).trim();
    if (!name) return '';
    return name.split(/\s+/).map(function (part) {
      if (part.length <= 2) return part;
      return part.charAt(0) + '***';
    }).join(' ');
  }

  function maskAddress(value) {
    var address = String(value === null || value === undefined ? '' : value).trim();
    return address ? '[endereço protegido]' : '';
  }

  function maskGeneric(value) {
    var text = String(value === null || value === undefined ? '' : value).trim();
    return text ? '***' : '';
  }

  function safeDecodeURIComponent(value) {
    try {
      return decodeURIComponent(String(value === null || value === undefined ? '' : value));
    } catch (e) {
      return String(value === null || value === undefined ? '' : value);
    }
  }

  function clearSession() {
    try {
      localStorage.removeItem('amoranimal_token');
      localStorage.removeItem('amoranimal_usuario');
      localStorage.removeItem('amoranimal_session_expiry');
    } catch (e) {}
  }

  function isAdmin() {
    try {
      var token = localStorage.getItem('amoranimal_token');
      if (!token) return false;
      var expiry = parseInt(localStorage.getItem('amoranimal_session_expiry') || '0', 10);
      if (!expiry || Date.now() > expiry) {
        clearSession();
        return false;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  global.Safe = {
    escapeHtml: escapeHtml,
    escapeAttr: escapeAttr,
    attr: escapeAttr,
    safeUrl: safeUrl,
    url: safeUrl,
    maskCpf: maskCpf,
    maskCnpj: maskCnpj,
    maskPhone: maskPhone,
    maskCep: maskCep,
    maskEmail: maskEmail,
    maskName: maskName,
    maskAddress: maskAddress,
    maskGeneric: maskGeneric,
    safeDecodeURIComponent: safeDecodeURIComponent,
    clearSession: clearSession,
    isAdmin: isAdmin
  };
})(window);
