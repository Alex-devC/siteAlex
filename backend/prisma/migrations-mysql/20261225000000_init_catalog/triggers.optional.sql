-- Triggers opcionais para MySQL 8.0+ (executar via cliente mysql CLI)
-- Reforçam no nível do banco as mesmas invariantes já aplicadas pela camada de serviço.

DELIMITER $$

DROP TRIGGER IF EXISTS `Track_validate_hierarchy_bi`$$
CREATE TRIGGER `Track_validate_hierarchy_bi`
BEFORE INSERT ON `Track`
FOR EACH ROW
BEGIN
  DECLARE v_parent_type VARCHAR(20);

  IF NEW.`trackType` = 'DERIVED' THEN
    SELECT `trackType` INTO v_parent_type
    FROM `Track`
    WHERE `id` = NEW.`parentTrackId`;

    IF v_parent_type IS NULL THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Música principal não encontrada.';
    END IF;

    IF v_parent_type <> 'PRIMARY' THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Uma versão derivada não pode ser vinculada a outra versão derivada.';
    END IF;
  END IF;
END$$

DROP TRIGGER IF EXISTS `Track_validate_hierarchy_bu`$$
CREATE TRIGGER `Track_validate_hierarchy_bu`
BEFORE UPDATE ON `Track`
FOR EACH ROW
BEGIN
  DECLARE v_parent_type VARCHAR(20);
  DECLARE v_children_count INT DEFAULT 0;

  IF NEW.`trackType` = 'DERIVED' THEN
    SELECT `trackType` INTO v_parent_type
    FROM `Track`
    WHERE `id` = NEW.`parentTrackId`;

    IF v_parent_type IS NULL THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Música principal não encontrada.';
    END IF;

    IF v_parent_type <> 'PRIMARY' THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Uma versão derivada não pode ser vinculada a outra versão derivada.';
    END IF;
  END IF;

  IF OLD.`trackType` = 'PRIMARY' AND NEW.`trackType` = 'DERIVED' THEN
    SELECT COUNT(*) INTO v_children_count
    FROM `Track`
    WHERE `parentTrackId` = OLD.`id`;

    IF v_children_count > 0 THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Não é possível converter em versão derivada uma música principal que possui versões vinculadas.';
    END IF;
  END IF;
END$$

DELIMITER ;
