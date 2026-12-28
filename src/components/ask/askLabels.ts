import { UNTHEMED } from "../../data/ask.js";
import { formatBreachCategory } from "../../utils/labelConversion.js";

/** Theme names as shown on Ask. "Principles" alone says nothing to someone outside the FCA. */
export const themeName = (code: string) => (code === UNTHEMED ? "No theme recorded" : code === "PRINCIPLES" ? "FCA principles" : code === "AML_CFT" ? "AML and terrorist financing" : formatBreachCategory(code));
