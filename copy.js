export const MACHINE_NAME = 'Garrita Michii';
export const WELCOME = [
  'Hola, nanai ♡',
  'Hice esta maquinita solo para ti. Adentro hay 45 cositas que quería decirte, dedicarte y prometerte, y una más, muy especial, guardada hasta el fondo.',
  'Tienes 3 fichas cada día hasta Navidad. No te preocupes si a veces la garra se resbala, así son estas máquinas, pero te prometo que esta está de tu lado.',
  'Juega con calma, bonoboncita, cada premio lo hice pensando en ti.',
];
export const FAIL_LINES = [
  '¡Casiii, papoi! Se resbaló, pero ya mero 💗',
  'Uy, se escapó… inténtalo otra vez, princesita',
  'Esa cápsula se hizo la difícil, igualito que tú a veces 🙈',
];
export const pickFail = (rand = Math.random) => FAIL_LINES[Math.min(FAIL_LINES.length - 1, Math.floor(rand() * FAIL_LINES.length))];
export const NO_TOKENS = 'La maquinita ya se fue a dormir, igual que a ti te encanta 😴 Mañana despierta con 3 fichas nuevas. Descansa bonito, nanai.';
export const LEGEND_DAY = '✨ Hoy algo cambió en la máquina… la probabilidad de la cápsula legendaria aumentó ✨';
export const LEGEND_LOCKED = '🔒 Esta cápsula no se abre sola. Búscame, quiero estar contigo cuando la abras.';
export const LEGEND_NOT_YET = 'Todavía no es tiempo… 💫';
export const QUESTION = 'Michell, ¿me permitirías volver a ser tu novio?';
export const NO_CODE = 'Pídele tu link a Kendrick 💌';
export const NET_ERROR = 'No me pude conectar, nanai. Revisa tu internet e inténtalo otra vez 💗';
export const ALL_COLLECTED = '¡Ya tienes todo, papoi! 💝';
export const WRONG_KEY = 'Esa no es la llave… 🔑';
export const KIND_LABEL = { cumplido: 'Cumplido', cancion: 'Canción dedicada', vale: 'Vale canjeable', legendaria: 'Legendaria' };
