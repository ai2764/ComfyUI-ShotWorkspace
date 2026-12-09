import copy,json,sys,unittest
from pathlib import Path
from types import SimpleNamespace
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from contract import make_shot,SECTION_KEYS
from llm_runtime import AuthoringService
from test_contract import workspace

class AuthoringModeTests(unittest.TestCase):
 def test_explicit_normal_ignores_dormant_plan_and_legacy_required_flag(self):
  w=workspace();s=w['shots'][0];s.update(authoring_mode='shot_description',action_plan_required=True,action_plan={'old':'draft'})
  shot=make_shot(json.dumps(w));self.assertEqual(shot['authoring_mode'],'shot_description');self.assertNotIn('action_plan',shot['inputs']);self.assertTrue(shot['action_plan_confirmed'])
 def test_action_mode_requires_a_confirmed_plan_even_without_legacy_flag(self):
  w=workspace();s=w['shots'][0];s.update(authoring_mode='action_sequence',action_plan_required=False)
  self.assertFalse(make_shot(json.dumps(w))['action_plan_confirmed'])
 def test_mode_is_in_new_fingerprints_but_legacy_normal_basis_is_unchanged(self):
  w=workspace();normal=make_shot(json.dumps(w));self.assertNotIn('authoring_mode',normal['inputs'])
  w['shots'][0]['authoring_mode']='shot_description';explicit=make_shot(json.dumps(w));self.assertEqual(explicit['inputs']['authoring_mode'],'shot_description');self.assertNotEqual(normal['revision'],explicit['revision'])
 def test_invalid_explicit_mode_is_rejected(self):
  w=workspace();w['shots'][0]['authoring_mode']='unknown'
  with self.assertRaisesRegex(ValueError,'mode'):make_shot(json.dumps(w))
 def test_normal_write_has_no_approved_action_plan_or_action_rules(self):
  w=workspace();s=w['shots'][0];s.update(authoring_mode='shot_description',action_plan_required=True,action_plan={'old':'draft'});calls=[]
  def complete(stage,instructions,payload,**kwargs):
   calls.append((instructions,payload));sections={k:'None'for k in SECTION_KEYS};sections['subject_definitions']='<Picture 1> <Picture 2>'
   return {'value':kwargs['validate'](sections),'timing':{}}
  result=AuthoringService(SimpleNamespace(complete_json=complete)).write_prompt(w)
  self.assertNotIn('approved_action_plan',calls[0][0])
  self.assertNotIn('approved_action_plan',calls[0][1]);self.assertEqual(result['prompt_basis']['authoring_mode'],'shot_description')
 def test_refinement_endpoints_reject_the_wrong_explicit_mode(self):
  w=workspace();s=w['shots'][0];service=AuthoringService(None)
  s['authoring_mode']='shot_description'
  with self.assertRaisesRegex(ValueError,'mode'):service.refine_action_sequence(w)
  s['authoring_mode']='action_sequence'
  with self.assertRaisesRegex(ValueError,'mode'):service.refine_description(w)

if __name__=='__main__':unittest.main()
