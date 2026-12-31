import { createRoot } from "react-dom/client";
import { Simulator } from "@/components/Simulator";
import { THEME_SCRIPT } from "@/lib/theme";

// 로컬 파일에서도 서버 버전과 같은 테마 초기화 코드를 쓴다.
const theme = document.createElement("script");
theme.textContent = THEME_SCRIPT;
document.head.appendChild(theme);

const root = document.getElementById("root");
if (root) createRoot(root).render(<Simulator />);
