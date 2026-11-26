// Normalização da descrição de um lançamento: a chave de "iguais" (fila de classificação) e, na Entrega 3,
// das regras de categorização. Função pura.
//
// A fatura do Itaú traz o estabelecimento (cortado em 22 caracteres), a cidade e o país ("BRA"), ora em
// colunas de largura fixa ("Amazon Br              Sao Paulo     Bra"), ora colados ("Augusta Docessao Paulobra").
// Também pode trazer a parcela no texto ("Sempre De Samsung 06/21SAO PAULO BRA").

// Cidades retiradas do fim da descrição. O Itaú corta a cidade em 13 caracteres ("Rio De Janeir"), então cada
// cidade também vale cortada. Cidade fora da lista continua na chave: ela fica estável de um mês para o outro,
// só menos limpa. Pode crescer à vontade (a chave de deduplicação não depende desta lista).
const BR_CITIES = [
	'sao paulo', 'so paulo', 'sao bernardo do campo', 'sao caetano do sul', 'santo andre', 'osasco', 'barueri',
	'guarulhos', 'campinas', 'curitiba', 'itanhaem', 'santos', 'jundiai', 'sorocaba', 'cotia', 'carapicuiba',
	'diadema', 'maua', 'taboao da serra', 'sao jose dos campos', 'ribeirao preto', 'rio de janeiro', 'niteroi',
	'belo horizonte', 'brasilia', 'porto alegre', 'florianopolis', 'salvador', 'recife', 'fortaleza', 'goiania',
	'manaus', 'belem', 'vitoria', 'natal', 'joao pessoa', 'maceio', 'aracaju', 'teresina', 'sao luis',
	'campo grande', 'cuiaba', 'londrina', 'maringa', 'joinville', 'blumenau', 'balneario camboriu', 'ubatuba',
	'guaruja', 'bertioga', 'atibaia', 'campos do jordao'
]
// Compras no exterior terminam com o país (código de 3 letras) em vez de "bra". Só é retirado quando a
// cidade antes dele é conhecida, para não cortar um nome que por acaso termine com essas letras.
const FOREIGN_CITIES = [
	'san francisco', 'mountain view', 'palo alto', 'menlo park', 'cupertino', 'sunnyvale', 'seattle', 'redmond',
	'new york', 'los angeles', 'miami', 'orlando', 'dublin', 'london', 'amsterdam', 'luxembourg', 'singapore',
	'toronto', 'lisboa', 'lisbon', 'paris', 'madrid', 'barcelona', 'berlin', 'zurich', 'buenos aires', 'santiago'
]
const FOREIGN_COUNTRIES = ['usa', 'irl', 'gbr', 'nld', 'lux', 'sgp', 'can', 'prt', 'fra', 'esp', 'deu', 'che', 'arg', 'chl']

const withTruncated = (list) => [...new Set(list.flatMap((c) => [c, c.slice(0, 13).trim()]))].sort((a, b) => b.length - a.length)
export const CITIES = withTruncated(BR_CITIES)
const FOREIGN = withTruncated(FOREIGN_CITIES)

// Prefixos de crédito: o estorno fica com a mesma chave da compra (e abate a mesma categoria).
const CREDIT_PREFIXES = ['cancelamento de compra - ', 'estorno de compra - ', 'estorno - ']

export function stripAccents(text) {
	return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

/** Minúsculas, sem acento e com os espaços colapsados (base da chave de deduplicação). */
export function basicText(text) {
	return stripAccents(String(text ?? '')).toLowerCase().replace(/\s+/g, ' ').trim()
}

/**
 * Descrição normalizada: minúsculas, sem acento, sem parcela "NN/NN", sem cidade e "bra" no fim,
 * sem espaços em volta de "*" e com espaços colapsados.
 */
export function normalizeDescription(text) {
	let s = basicText(text)
	for (const prefix of CREDIT_PREFIXES) {
		if (s.startsWith(prefix)) s = s.slice(prefix.length)
	}
	s = s.replace(/(^|\D)\d{2}\/\d{2}(?!\d)/g, '$1 ')
	s = s.replace(/\s*\*\s*/g, '*').replace(/\s+/g, ' ').trim()

	if (s.length > 3 && s.endsWith('bra')) {
		s = s.slice(0, -3).trim()
		const city = CITIES.find((c) => s.endsWith(c) && s.length > c.length)
		if (city) s = s.slice(0, -city.length).trim()
	} else {
		const country = FOREIGN_COUNTRIES.find((c) => s.endsWith(c))
		const rest = country ? s.slice(0, -country.length).trim() : ''
		const city = country && FOREIGN.find((c) => rest.endsWith(c) && rest.length > c.length)
		if (city) s = rest.slice(0, -city.length).trim()
	}
	return s.slice(0, 200)
}
