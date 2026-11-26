import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeDescription, basicText } from './description-norm.js'

test('normalização: largura fixa e colado viram a mesma chave', () => {
	assert.equal(normalizeDescription('Sempre De Samsung      Sao Paulo     Bra'), 'sempre de samsung')
	assert.equal(normalizeDescription('SEMPRE DE SAMSUNG 06/21SAO PAULO BRA'), 'sempre de samsung')
	assert.equal(normalizeDescription('Sempre De Samsung Sao Paulo Bra'), 'sempre de samsung')
	assert.equal(normalizeDescription('Augusta Docessao Paulobra'), 'augusta doces')
	assert.equal(normalizeDescription('Amazon Br              Sao Paulo     Bra'), 'amazon br')
})

test('normalização: parcela no texto, outras cidades e estabelecimento sem cidade', () => {
	assert.equal(normalizeDescription('Leiturinha S.a 07/12'), 'leiturinha s.a')
	assert.equal(normalizeDescription('Leiturinhacampinasbra'), 'leiturinha')
	assert.equal(normalizeDescription('Ebn*spotifycuritibabra'), 'ebn*spotify')
	assert.equal(normalizeDescription('Netflix Entretenimentobarueribra'), 'netflix entretenimento')
	assert.equal(normalizeDescription('Jim.com* Vanessa Bati  Sao Bernardo  Bra'), 'jim.com*vanessa bati')
	assert.equal(normalizeDescription('Itaú Avisa'), 'itau avisa')
	assert.equal(normalizeDescription('Mensalidade - Plano Do Cartão'), 'mensalidade - plano do cartao')
})

test('normalização: espaços em volta do "*" e prefixo de estorno', () => {
	assert.equal(normalizeDescription('Dl          *Uberridessao Paulobra'), 'dl*uberrides')
	assert.equal(normalizeDescription('Dl*uberridessao Paulobra'), 'dl*uberrides')
	assert.equal(normalizeDescription('99app       *99appsao Paulobra'), '99app*99app')
	assert.equal(
		normalizeDescription('Cancelamento De Compra - Amazonmktplc*cairocommsao Bernardobra'),
		normalizeDescription('Amazonmktplc*cairocommsao Bernardobra')
	)
})

test('normalização: cidade cortada em 13 caracteres e compras no exterior', () => {
	assert.equal(normalizeDescription('Amazonmktplc*gamelandi Rio De Janeir Bra'), 'amazonmktplc*gamelandi')
	assert.equal(normalizeDescription('Pg *Alexandre Mendes Brio De Janeirbra'), 'pg*alexandre mendes b')
	assert.equal(normalizeDescription('Openaisan Franciscousa'), 'openai')
	assert.equal(normalizeDescription('Openai *chatgpt Subscrsan Franciscousa'), 'openai*chatgpt subscr')
	// Estabelecimento cortado que termina em "Bra" (de "Brasa") continua inteiro.
	assert.equal(normalizeDescription('Jambu Churrasco Na Bra Sao Paulo Bra'), 'jambu churrasco na bra')
	// Só uma cidade sai: "Santos" no nome do estabelecimento fica.
	assert.equal(normalizeDescription('Spazio Santossao Paulobra'), 'spazio santos')
	assert.equal(normalizeDescription('Casa Usa'), 'casa usa')
})

test('normalização: não corta o que não é cidade nem país', () => {
	assert.equal(normalizeDescription('Mercado'), 'mercado')
	assert.equal(normalizeDescription('Aluguel 2026'), 'aluguel 2026')
	assert.equal(normalizeDescription('bra'), 'bra')
	assert.equal(normalizeDescription('Sao Paulobra'), 'sao paulo')
	assert.equal(basicText('  Café   COM  Leite '), 'cafe com leite')
})
