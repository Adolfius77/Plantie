CREATE DATABASE IF NOT EXISTS planti_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE planti_db;

CREATE TABLE IF NOT EXISTS lecturas_sensores (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  fecha_hora DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  humedad_suelo INT NOT NULL,
  temperatura DECIMAL(5,2) NULL,
  humedad_aire DECIMAL(5,2) NULL,
  luz INT NOT NULL,
  bomba_activa TINYINT(1) NOT NULL DEFAULT 0,
  estado_mascota VARCHAR(20) NOT NULL,
  PRIMARY KEY (id),
  INDEX idx_lecturas_fecha_hora (fecha_hora)
) ENGINE=InnoDB;
