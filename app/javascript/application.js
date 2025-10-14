// Entry point for the build script in your package.json
import "@hotwired/turbo-rails"
import "./controllers"
import { startPhaserGame } from "./game";

document.addEventListener('turbo:load', () => {
	let container = document.getElementById('phaser-game');
	if (!container) {
		container = document.createElement('div');
		container.id = 'phaser-game';
		document.body.appendChild(container);
	}
	startPhaserGame();
});
console.log("Hello from app/javascript/application.js");