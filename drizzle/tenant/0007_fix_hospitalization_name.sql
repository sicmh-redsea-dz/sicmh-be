UPDATE `inventory_locations`
SET `name` = 'Hospitalización'
WHERE `code` = 'hospitalization'
  AND BINARY `name` = BINARY 'Hospitalizaci?n';
