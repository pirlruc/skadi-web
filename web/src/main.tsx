import { mount, registerWorker } from "./boot.tsx";
import "./index.css";

mount(document.getElementById("root"), window.location.origin);
registerWorker(import.meta.env.PROD, navigator);
