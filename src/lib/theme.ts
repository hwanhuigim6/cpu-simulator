export type Theme = "light" | "dark";

export const THEME_KEY = "theme";

/**
 * 화면을 그리기 전에 실행하는 코드.
 * 저장해 둔 테마를 React보다 먼저 적용해서, 열 때 밝은 화면이 번쩍이지 않게 한다.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
