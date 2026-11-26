import { Suspense } from 'react'
import { api } from '@/lib/api'
import { PageHeader } from '@/components/ui'
import { RulesManager } from './rules-manager'

export const metadata = { title: 'Regras' }

export default function RulesPage() {
	return (
		<div>
			<PageHeader title="Regras de classificação" />
			<p className="mb-4 text-sm text-muted">
				O histórico já classifica sozinho a descrição que você classificou 2 vezes ou mais, sempre na mesma categoria, e sugere quando houve uma só vez
				ou categorias diferentes. As regras daqui vêm antes do histórico (exceto o prefixo que só sugere, usado quando não há histórico).
				Exata: a descrição normalizada inteira. Prefixo: o começo dela (ex.: <code>ifd*</code> para iFood).
			</p>
			<Suspense fallback={<p className="text-sm text-muted">Carregando…</p>}>
				<Rules />
			</Suspense>
		</div>
	)
}

async function Rules() {
	const [rules, groups] = await Promise.all([api('/categorization-rules'), api('/category-groups?includeArchived=true')])
	return <RulesManager rules={rules ?? []} groups={groups ?? []} />
}
