import * as Phaser from 'phaser';
import { ajustarVista, conectarEscena } from '@greenborn/controles-juego/phaser';

const ANCHO = 1600, ALTO = 1200;

export function iniciar({ marco, contenedor, cuadro, sumarPunto }) {
  const { controles } = marco;

  class Arena extends Phaser.Scene {
    create() {
      conectarEscena({ escena: this, controles });
      this.add.grid(ANCHO / 2, ALTO / 2, ANCHO, ALTO, 80, 80, 0x7fa65a, 1, 0x6d914b, 1);
      this.monedas = Array.from({ length: 14 }, () => this.add.circle(0, 0, 13, 0xffd166).setStrokeStyle(3, 0x9a6b00));
      this.monedas.forEach(m => this.ubicar(m));
      this.destino = null;
      this.marca = this.add.circle(0, 0, 10).setStrokeStyle(3, 0xffffff).setVisible(false);
      this.sombra = this.add.ellipse(0, 0, 40, 18, 0x000000, 0.25);
      this.jugador = this.add.container(ANCHO / 2, ALTO / 2, [
        this.add.rectangle(0, 0, 36, 40, 0xd94f4f), this.add.rectangle(0, -30, 26, 22, 0xf0c9a0),
      ]);
      this.piso = { x: ANCHO / 2, y: ALTO / 2 };
      this.z = 0; this.vz = 0;

      const cam = this.cameras.main;
      cam.setBackgroundColor('#3d5230');
      this.vista = ajustarVista({ escena: this, anchoVista: 640, altoVista: 420 });
      // Toque o clic: caminar hasta ese punto. Llega en píxeles del contenedor.
      this.events.once('shutdown', controles.on('toque', ({ x, y }) => {
        const p = cam.getWorldPoint(x, y);
        this.destino = { x: Phaser.Math.Clamp(p.x, 20, ANCHO - 20), y: Phaser.Math.Clamp(p.y, 20, ALTO - 20) };
      }));
    }
    ubicar(m) { m.setPosition(Phaser.Math.Between(40, ANCHO - 40), Phaser.Math.Between(40, ALTO - 40)); }

    update(tiempo, delta) {
      cuadro();
      if (marco.pausado) return;
      const dt = Math.min(0.05, delta / 1000);
      this.vista.fijarFactor(Phaser.Math.Clamp(this.vista.factor * controles.escala('zoom'), 0.6, 2.5));

      let { x, y } = controles.vector('mover');
      const vel = (controles.activo('correr') ? 380 : 210) * dt;
      if (x || y) this.destino = null;
      else if (this.destino) {
        const dx = this.destino.x - this.piso.x, dy = this.destino.y - this.piso.y, d = Math.hypot(dx, dy);
        if (d <= vel) this.destino = null;
        else { x = dx / d; y = dy / d; }
      }
      this.piso.x = Phaser.Math.Clamp(this.piso.x + x * vel, 20, ANCHO - 20);
      this.piso.y = Phaser.Math.Clamp(this.piso.y + y * vel, 20, ALTO - 20);

      if (this.z === 0 && controles.presionado('saltar')) this.vz = 420;
      this.vz -= 1200 * dt;
      this.z = Math.max(0, this.z + this.vz * dt);
      if (this.z === 0) this.vz = 0;

      this.sombra.setPosition(this.piso.x, this.piso.y).setScale(1 - this.z / 200);
      this.jugador.setPosition(this.piso.x, this.piso.y - 20 - this.z);
      this.marca.setVisible(!!this.destino);
      if (this.destino) this.marca.setPosition(this.destino.x, this.destino.y);
      this.cameras.main.centerOn(this.piso.x, this.piso.y);
      for (const m of this.monedas) {
        if (Math.hypot(m.x - this.piso.x, m.y - this.piso.y) < 34) { sumarPunto(); this.ubicar(m); }
      }
    }
  }

  return new Phaser.Game({
    type: Phaser.AUTO,
    parent: contenedor,
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    scene: Arena,
    banner: false,
  });
}
