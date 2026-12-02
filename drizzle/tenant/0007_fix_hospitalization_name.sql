UPDATE `inventory_locations`
SET `name` = 'Hospitalización'
WHERE `code` = 'hospitalization'
  AND CAST(`name` AS BINARY) = CAST('Hospitalizaci?n' AS BINARY);
