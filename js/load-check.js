// Script clássico (não é módulo) para funcionar mesmo quando os módulos não
// carregam. Navegadores como Chrome e Edge bloqueiam ES modules abertos direto
// do disco (file://); nesse caso o quadro não aparece e este aviso explica o
// que fazer. O ui.js marca <html data-app="ready"> quando inicia.
window.addEventListener('load', function () {
  if (document.documentElement.dataset.app === 'ready') return;

  var box = document.getElementById('load-error');
  var text = document.getElementById('load-error-text');
  if (!box || !text) return;

  if (location.protocol === 'file:') {
    text.textContent =
      'O navegador bloqueia módulos JavaScript abertos direto do arquivo. ' +
      'No terminal, dentro da pasta do projeto, rode "python3 -m http.server 8000" ' +
      'e acesse http://localhost:8000. Ou use a versão publicada no GitHub Pages.';
  } else {
    text.textContent =
      'Não foi possível iniciar o app. Atualize o navegador para uma versão recente e recarregue a página.';
  }
  box.hidden = false;
});
