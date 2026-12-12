export const MIN_SERVICE_SEARCH_LENGTH = 4;

export interface SearchableServiceFields {
  service_id?: string | null;
  customer_name?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  observations?: string | null;
}

/**
 * Normaliza o termo de busca e só o ativa quando possuir ao menos
 * MIN_SERVICE_SEARCH_LENGTH caracteres úteis (desconsiderando espaços nas pontas).
 */
export const normalizeEffectiveSearchTerm = (term?: string | null): string => {
  const trimmed = (term ?? "").trim().toLowerCase();
  return trimmed.length >= MIN_SERVICE_SEARCH_LENGTH ? trimmed : "";
};

export const hasEffectiveSearchTerm = (term?: string | null): boolean => {
  return normalizeEffectiveSearchTerm(term).length >= MIN_SERVICE_SEARCH_LENGTH;
};

export const filterServicesBySearchTerm = <T extends SearchableServiceFields>(
  services: T[],
  searchTerm?: string | null
): T[] => {
  const term = normalizeEffectiveSearchTerm(searchTerm);
  if (!term) return services;

  return services.filter((service) => {
    return (
      (service.service_id?.toLowerCase() || "").includes(term) ||
      (service.customer_name?.toLowerCase() || "").includes(term) ||
      (service.address?.toLowerCase() || "").includes(term) ||
      (service.phone?.toLowerCase() || "").includes(term) ||
      (service.email?.toLowerCase() || "").includes(term) ||
      (service.observations?.toLowerCase() || "").includes(term)
    );
  });
};
