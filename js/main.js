/**
 * Ponto de entrada modular do frontend (ES6 Modules)
 * Unidade Curricular: Programação para a Internet 2 (IFSC Garopaba)
 */

import * as Constants from "./config/constants.js?v=20261211_aval6";
import * as Rubricas from "./config/rubricasData.js?v=20261217_notas1";
import * as AvaliacaoData from "./config/avaliacaoData.js?v=20261211_aval6";
import * as Formatters from "./utils/formatters.js";
import * as Toast from "./utils/toast.js";
import * as StorageService from "./services/storageService.js?v=20261211_aval6";
import * as ApiService from "./services/apiService.js?v=20261211_aval6";
import * as AuthService from "./services/authService.js?v=20261211_aval6";
import * as AvaliacaoService from "./services/avaliacaoService.js?v=20261217_notas1";
import * as NavigationView from "./views/navigationView.js";
import * as SnctView from "./views/snctView.js";
import * as RubricasView from "./views/rubricasView.js?v=20261217_notas1";
import * as DemandasView from "./views/demandasView.js";
import * as AvaliacaoView from "./views/avaliacaoView.js?v=20261217_notas1";

// Integração unificada no namespace global:
window.ProgWeb2 = {
  Constants,
  Rubricas,
  AvaliacaoData,
  Formatters,
  Toast,
  StorageService,
  ApiService,
  AuthService,
  AvaliacaoService,
  NavigationView,
  SnctView,
  RubricasView,
  DemandasView,
  AvaliacaoView
};

console.info("⚡ [ProgWeb 2] Camada de Visualização & Views carregada com sucesso:", Object.keys(window.ProgWeb2));
